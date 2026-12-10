#ifdef _WIN32
  #define _WIN32_WINNT 0x0601
  #include <winsock2.h>
  #include <ws2tcpip.h>
  #pragma comment(lib, "ws2_32.lib")
  typedef SOCKET socket_t;
#else
  #include <sys/socket.h>
  #include <netinet/in.h>
  #include <unistd.h>
  typedef int socket_t;
  #define INVALID_SOCKET -1
  #define closesocket close
#endif

#include <iostream>
#include <fstream>
#include <sstream>
#include <string>
#include <iomanip>
#include <cmath>
#include <cstdlib>

using namespace std;

const int MAX_ACCOUNTS = 100;
const int MAX_TRANSACTIONS = 500;
const string ACCOUNTS_FILE = "accounts.txt";
const string TRANSACTIONS_FILE = "transactions.txt";

int accNumbers[MAX_ACCOUNTS];
string accNames[MAX_ACCOUNTS];
double accBalances[MAX_ACCOUNTS];
int totalAccounts = 0;

int transAccNumbers[MAX_TRANSACTIONS];
string transTypes[MAX_TRANSACTIONS];
double transAmounts[MAX_TRANSACTIONS];
int totalTransactions = 0;

// ==================== CORE C++ BANKING LOGIC ====================
int findAccountIndex(int targetAccNo) {
    for (int i = 0; i < totalAccounts; i++) {
        if (accNumbers[i] == targetAccNo) return i;
    }
    return -1;
}

bool recordTransaction(int accNo, const string &type, double amount) {
    if (totalTransactions >= MAX_TRANSACTIONS) return false;
    transAccNumbers[totalTransactions] = accNo;
    transTypes[totalTransactions] = type;
    transAmounts[totalTransactions] = amount;
    totalTransactions++;
    return true;
}

void loadDataFromFiles() {
    totalAccounts = 0;
    totalTransactions = 0;

    ifstream accFile(ACCOUNTS_FILE.c_str());
    if (accFile.is_open()) {
        string line;
        while (getline(accFile, line)) {
            if (line.empty()) continue;
            istringstream record(line);
            int accNo;
            double balance;
            string name;
            if (!(record >> accNo >> balance)) continue;
            getline(record >> ws, name);
            if (accNo <= 0 || !isfinite(balance) || balance < 0 || name.empty()) continue;
            if (findAccountIndex(accNo) != -1 || totalAccounts >= MAX_ACCOUNTS) continue;

            accNumbers[totalAccounts] = accNo;
            accBalances[totalAccounts] = balance;
            accNames[totalAccounts] = name;
            totalAccounts++;
        }
        accFile.close();
    }

    ifstream transFile(TRANSACTIONS_FILE.c_str());
    if (transFile.is_open()) {
        int accNo;
        string type;
        double amount;
        while (transFile >> accNo >> type >> amount) {
            if (findAccountIndex(accNo) == -1 || !isfinite(amount) || amount <= 0) continue;
            if (totalTransactions >= MAX_TRANSACTIONS) break;
            transAccNumbers[totalTransactions] = accNo;
            transTypes[totalTransactions] = type;
            transAmounts[totalTransactions] = amount;
            totalTransactions++;
        }
        transFile.close();
    }
    cout << "[Loaded] " << totalAccounts << " account(s) and " << totalTransactions << " transaction(s).\n";
}

void saveDataToFiles() {
    ofstream accFile(ACCOUNTS_FILE.c_str());
    if (accFile.is_open()) {
        accFile << fixed << setprecision(2);
        for (int i = 0; i < totalAccounts; i++) {
            accFile << accNumbers[i] << " " << accBalances[i] << " " << accNames[i] << "\n";
        }
        accFile.close();
    }

    ofstream transFile(TRANSACTIONS_FILE.c_str());
    if (transFile.is_open()) {
        transFile << fixed << setprecision(2);
        for (int i = 0; i < totalTransactions; i++) {
            transFile << transAccNumbers[i] << " " << transTypes[i] << " " << transAmounts[i] << "\n";
        }
        transFile.close();
    }
}

// ==================== URL & JSON HELPERS ====================
string urlDecode(const string &str) {
    string res;
    for (size_t i = 0; i < str.length(); i++) {
        if (str[i] == '+') res += ' ';
        else if (str[i] == '%' && i + 2 < str.length()) {
            int hexVal = strtol(str.substr(i + 1, 2).c_str(), nullptr, 16);
            res += static_cast<char>(hexVal);
            i += 2;
        } else {
            res += str[i];
        }
    }
    return res;
}

string getParam(const string &query, const string &key) {
    string pattern = key + "=";
    size_t pos = query.find(pattern);
    if (pos == string::npos) return "";
    pos += pattern.length();
    size_t end = query.find('&', pos);
    string val = (end == string::npos) ? query.substr(pos) : query.substr(pos, end - pos);
    return urlDecode(val);
}

string escapeJson(const string &s) {
    string out;
    for (char c : s) {
        if (c == '"') out += "\\\"";
        else if (c == '\\') out += "\\\\";
        else out += c;
    }
    return out;
}

string buildStateJson(bool ok, const string &message) {
    ostringstream ss;
    ss << fixed << setprecision(2);
    ss << "{\"ok\":" << (ok ? "true" : "false")
       << ",\"message\":\"" << escapeJson(message) << "\""
       << ",\"accounts\":[";
    for (int i = 0; i < totalAccounts; i++) {
        if (i > 0) ss << ",";
        ss << "{\"accNo\":" << accNumbers[i]
           << ",\"name\":\"" << escapeJson(accNames[i]) << "\""
           << ",\"balance\":" << accBalances[i] << "}";
    }
    ss << "],\"transactions\":[";
    for (int i = 0; i < totalTransactions; i++) {
        if (i > 0) ss << ",";
        ss << "{\"accNo\":" << transAccNumbers[i]
           << ",\"type\":\"" << escapeJson(transTypes[i]) << "\""
           << ",\"amount\":" << transAmounts[i] << "}";
    }
    ss << "]}";
    return ss.str();
}

string readStaticFile(const string &filename) {
    ifstream f(filename.c_str(), ios::binary);
    if (!f.is_open()) return "";
    ostringstream ss;
    ss << f.rdbuf();
    return ss.str();
}

// ==================== API ROUTER ====================
string handleApiRequest(const string &path, const string &query) {
    if (path == "/api/state") {
        return buildStateJson(true, "Data loaded from C++ files");
    }

    if (path == "/api/create") {
        if (totalAccounts >= MAX_ACCOUNTS)
            return buildStateJson(false, "Error: Maximum bank capacity reached.");

        int accNo = atoi(getParam(query, "accNo").c_str());
        string name = getParam(query, "name");
        double deposit = atof(getParam(query, "deposit").c_str());

        if (accNo <= 0)
            return buildStateJson(false, "Error: Account number must be a positive integer.");
        if (findAccountIndex(accNo) != -1)
            return buildStateJson(false, "Error: This account number already exists.");
        if (name.empty())
            return buildStateJson(false, "Error: Name cannot be empty.");
        if (!isfinite(deposit) || deposit < 0)
            return buildStateJson(false, "Error: Amount must be zero or greater.");
        if (deposit > 0 && totalTransactions >= MAX_TRANSACTIONS)
            return buildStateJson(false, "Error: Transaction storage is full.");

        accNumbers[totalAccounts] = accNo;
        accNames[totalAccounts] = name;
        accBalances[totalAccounts] = deposit;
        totalAccounts++;

        if (deposit > 0) recordTransaction(accNo, "Initial_Deposit", deposit);
        saveDataToFiles();

        return buildStateJson(true, "Success! Account created for " + name + " (Acc #" + to_string(accNo) + ").");
    }

    if (path == "/api/deposit") {
        int accNo = atoi(getParam(query, "accNo").c_str());
        double amount = atof(getParam(query, "amount").c_str());

        int idx = findAccountIndex(accNo);
        if (idx == -1) return buildStateJson(false, "Error: Account not found.");
        if (!isfinite(amount) || amount <= 0)
            return buildStateJson(false, "Error: Amount must be greater than zero.");
        if (totalTransactions >= MAX_TRANSACTIONS)
            return buildStateJson(false, "Error: Transaction storage is full.");

        accBalances[idx] += amount;
        recordTransaction(accNo, "Deposit", amount);
        saveDataToFiles();

        ostringstream msg;
        msg << fixed << setprecision(2) << "Deposit successful! New Balance: Rs. " << accBalances[idx];
        return buildStateJson(true, msg.str());
    }

    if (path == "/api/withdraw") {
        int accNo = atoi(getParam(query, "accNo").c_str());
        double amount = atof(getParam(query, "amount").c_str());

        int idx = findAccountIndex(accNo);
        if (idx == -1) return buildStateJson(false, "Error: Account not found.");
        if (!isfinite(amount) || amount <= 0)
            return buildStateJson(false, "Error: Amount must be greater than zero.");
        if (accBalances[idx] < amount) {
            ostringstream err;
            err << fixed << setprecision(2) << "Error: Insufficient balance! Available: Rs. " << accBalances[idx];
            return buildStateJson(false, err.str());
        }
        if (totalTransactions >= MAX_TRANSACTIONS)
            return buildStateJson(false, "Error: Transaction storage is full.");

        accBalances[idx] -= amount;
        recordTransaction(accNo, "Withdrawal", amount);
        saveDataToFiles();

        ostringstream msg;
        msg << fixed << setprecision(2) << "Withdrawal successful! Remaining Balance: Rs. " << accBalances[idx];
        return buildStateJson(true, msg.str());
    }

    if (path == "/api/transfer") {
        int senderNo = atoi(getParam(query, "sender").c_str());
        int receiverNo = atoi(getParam(query, "receiver").c_str());
        double amount = atof(getParam(query, "amount").c_str());

        int senderIdx = findAccountIndex(senderNo);
        if (senderIdx == -1) return buildStateJson(false, "Error: Sender account does not exist.");
        if (senderNo == receiverNo) return buildStateJson(false, "Error: Self-transfer is not allowed.");
        int receiverIdx = findAccountIndex(receiverNo);
        if (receiverIdx == -1) return buildStateJson(false, "Error: Receiver account does not exist.");
        if (!isfinite(amount) || amount <= 0)
            return buildStateJson(false, "Error: Amount must be greater than zero.");
        if (accBalances[senderIdx] < amount) {
            ostringstream err;
            err << fixed << setprecision(2) << "Error: Insufficient funds. Available: Rs. " << accBalances[senderIdx];
            return buildStateJson(false, err.str());
        }
        if (totalTransactions > MAX_TRANSACTIONS - 2)
            return buildStateJson(false, "Error: Not enough transaction storage.");

        accBalances[senderIdx] -= amount;
        accBalances[receiverIdx] += amount;
        recordTransaction(senderNo, "Transfer_Out_To_" + to_string(receiverNo), amount);
        recordTransaction(receiverNo, "Transfer_In_From_" + to_string(senderNo), amount);
        saveDataToFiles();

        return buildStateJson(true, "Transfer completed successfully!");
    }

    return buildStateJson(false, "Unknown API endpoint.");
}

int main() {
    loadDataFromFiles();

#ifdef _WIN32
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
        cerr << "WSAStartup failed.\n";
        return 1;
    }
#endif

    socket_t server_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (server_fd == INVALID_SOCKET) {
        cerr << "Socket creation failed.\n";
        return 1;
    }

    int opt = 1;
    setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, (const char *)&opt, sizeof(opt));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = INADDR_ANY;
    addr.sin_port = htons(8080);

    if (bind(server_fd, (sockaddr *)&addr, sizeof(addr)) < 0) {
        cerr << "Bind failed on port 8080.\n";
        return 1;
    }

    listen(server_fd, 10);
    cout << "====================================================\n";
    cout << "  NovaBank C++ Server Running at http://localhost:8080\n";
    cout << "  Open http://localhost:8080 in your browser!\n";
    cout << "====================================================\n";

    while (true) {
        socket_t client = accept(server_fd, nullptr, nullptr);
        if (client == INVALID_SOCKET) continue;

        char buffer[8192] = {0};
        int received = recv(client, buffer, sizeof(buffer) - 1, 0);
        if (received <= 0) {
            closesocket(client);
            continue;
        }

        string req(buffer, received);
        istringstream reqStream(req);
        string method, fullPath;
        reqStream >> method >> fullPath;

        string path = fullPath, query = "";
        size_t qPos = fullPath.find('?');
        if (qPos != string::npos) {
            path = fullPath.substr(0, qPos);
            query = fullPath.substr(qPos + 1);
        }

        string contentType = "text/html; charset=UTF-8";
        string body;
        string status = "200 OK";

        if (path.rfind("/api/", 0) == 0) {
            contentType = "application/json; charset=UTF-8";
            body = handleApiRequest(path, query);
        } else if (path == "/" || path == "/index.html") {
            body = readStaticFile("index.html");
        } else if (path == "/style.css") {
            contentType = "text/css; charset=UTF-8";
            body = readStaticFile("style.css");
        } else if (path == "/script.js") {
            contentType = "application/javascript; charset=UTF-8";
            body = readStaticFile("script.js");
        } else {
            status = "404 Not Found";
            body = "Not Found";
        }

        ostringstream response;
        response << "HTTP/1.1 " << status << "\r\n"
                 << "Content-Type: " << contentType << "\r\n"
                 << "Content-Length: " << body.size() << "\r\n"
                 << "Access-Control-Allow-Origin: *\r\n"
                 << "Connection: close\r\n\r\n"
                 << body;

        string resStr = response.str();
        send(client, resStr.c_str(), (int)resStr.size(), 0);
        closesocket(client);
    }

    closesocket(server_fd);
#ifdef _WIN32
    WSACleanup();
#endif
    return 0;
}