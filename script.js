document.addEventListener("DOMContentLoaded", function () {
    const MAX_ACCOUNTS = 100;

    let accounts = [];
    let transactions = [];

    function formatPKR(amount) {
        return "Rs. " + Number(amount).toLocaleString("en-PK", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function findAccount(accNo) {
        return accounts.find(acc => acc.accNo === Number(accNo));
    }


    async function callCppApi(endpoint, params = {}) {
        const query = new URLSearchParams(params).toString();
        const url = query ? `${endpoint}?${query}` : endpoint;
        const response = await fetch(url);
        const data = await response.json();

        if (data.accounts) accounts = data.accounts;
        if (data.transactions) transactions = data.transactions;
        refreshUI();
        return data;
    }


    callCppApi("/api/state").catch(() => {
        console.error("Could not connect to C++ server. Make sure server.exe is running!");
    });

    const navLinks = document.querySelectorAll(".sidebar nav a");
    const pages = {
        dashboard: document.getElementById("dashboardPage"),
        accounts: document.getElementById("accountsPage"),
        transfer: document.getElementById("transferPage"),
        deposit: document.getElementById("depositPage"),
        withdraw: document.getElementById("withdrawPage"),
        transactions: document.getElementById("transactionsPage"),
        balance: document.getElementById("balancePage")
    };

    const pageTitles = {
        dashboard: ["Dashboard Overview", "Real-time financial control center"],
        accounts: ["Customer Vaults", "Create, search, and manage bank accounts"],
        transfer: ["Fund Transfer", "Instant inter-account transfers"],
        deposit: ["Deposit Funds", "Credit PKR into customer accounts"],
        withdraw: ["Withdraw Funds", "Debit PKR from customer accounts"],
        transactions: ["Transaction Ledger", "Audit trail and account statements"],
        balance: ["Balance Inquiry", "Instant account verification"]
    };

    function switchPage(pageKey) {
        Object.keys(pages).forEach(key => {
            if (pages[key]) pages[key].style.display = key === pageKey ? "block" : "none";
        });

        navLinks.forEach(link => {
            link.classList.toggle("active", link.dataset.page === pageKey);
        });

        if (pageTitles[pageKey]) {
            document.getElementById("pageTitle").textContent = pageTitles[pageKey][0];
            document.getElementById("pageSubtitle").textContent = pageTitles[pageKey][1];
        }

        if (pageKey === "transactions") renderTransactionsTable();
    }

    navLinks.forEach(link => {
        link.addEventListener("click", function (e) {
            e.preventDefault();
            switchPage(this.dataset.page);
        });
    });

    document.querySelectorAll("[data-goto]").forEach(btn => {
        btn.addEventListener("click", function (e) {
            e.preventDefault();
            switchPage(this.dataset.goto);
        });
    });

    const accountModal = document.getElementById("accountModal");
    const openModalBtns = [
        document.getElementById("quickCreateAccount"),
        document.getElementById("openAccountModal"),
        document.getElementById("topbarCreateBtn"),
        document.getElementById("heroCreateBtn")
    ];
    const closeModalBtn = document.getElementById("closeModal");
    const cancelModalBtn = document.getElementById("cancelModalBtn");

    function openCreateModal() {
        document.getElementById("createAccountResult").innerHTML = "";
        accountModal.style.display = "flex";
        document.getElementById("accountNumber").focus();
    }

    function closeCreateModal() {
        accountModal.style.display = "none";
    }

    openModalBtns.forEach(btn => {
        if (btn) btn.addEventListener("click", openCreateModal);
    });

    closeModalBtn.addEventListener("click", closeCreateModal);
    cancelModalBtn.addEventListener("click", closeCreateModal);
    accountModal.addEventListener("click", e => {
        if (e.target === accountModal) closeCreateModal();
    });

    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && accountModal.style.display === "flex") {
            closeCreateModal();
        }
    });

    document.getElementById("accountForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        const resultDiv = document.getElementById("createAccountResult");

        const accNo = document.getElementById("accountNumber").value.trim();
        const name = document.getElementById("customerName").value.trim();
        const deposit = document.getElementById("initialBalance").value.trim();

        const res = await callCppApi("/api/create", { accNo, name, deposit });
        if (res.ok) {
            this.reset();
            resultDiv.innerHTML = `<div class="alert-success"><i class="fa-solid fa-circle-check"></i> ${res.message}</div>`;
        } else {
            resultDiv.innerHTML = `<div class="alert-error">${res.message}</div>`;
        }
    });

    function attachLivePreview(inputId, previewId) {
        const input = document.getElementById(inputId);
        const preview = document.getElementById(previewId);
        if (!input || !preview) return;

        input.addEventListener("input", function () {
            const val = parseInt(this.value, 10);
            if (!val) {
                preview.textContent = "";
                return;
            }
            const acc = findAccount(val);
            if (acc) {
                preview.style.color = "#34d399";
                preview.innerHTML = `<i class="fa-solid fa-user-check"></i> ${acc.name} • Balance: ${formatPKR(acc.balance)}`;
            } else {
                preview.style.color = "#f87171";
                preview.innerHTML = `<i class="fa-solid fa-circle-exclamation"></i> Account not found`;
            }
        });
    }

    attachLivePreview("depositAccount", "depositPreview");
    attachLivePreview("withdrawAccount", "withdrawPreview");
    attachLivePreview("senderAccount", "senderPreview");
    attachLivePreview("receiverAccount", "receiverPreview");

    document.getElementById("searchAccountBtn").addEventListener("click", function () {
        const accNo = parseInt(document.getElementById("searchAccountNumber").value, 10);
        const resultDiv = document.getElementById("searchResult");

        if (!accNo || accNo <= 0) {
            resultDiv.innerHTML = `<div class="alert-error">Please enter a valid account number.</div>`;
            return;
        }

        const acc = findAccount(accNo);
        if (!acc) {
            resultDiv.innerHTML = `<div class="alert-error">Account #${accNo} not found.</div>`;
        } else {
            resultDiv.innerHTML = `
                <div class="receipt-card">
                    <h4><i class="fa-solid fa-circle-check"></i> Account Found</h4>
                    <div class="receipt-row"><span>Account Number</span><strong>#${acc.accNo}</strong></div>
                    <div class="receipt-row"><span>Holder Name</span><strong>${acc.name}</strong></div>
                    <div class="receipt-row"><span>Current Balance</span><strong>${formatPKR(acc.balance)}</strong></div>
                </div>
            `;
        }
    });

    document.getElementById("depositForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        const accNo = document.getElementById("depositAccount").value.trim();
        const amount = document.getElementById("depositAmount").value.trim();
        const resultDiv = document.getElementById("depositResult");

        const res = await callCppApi("/api/deposit", { accNo, amount });
        if (res.ok) {
            this.reset();
            document.getElementById("depositPreview").textContent = "";
            resultDiv.innerHTML = `<div class="alert-success"><i class="fa-solid fa-circle-check"></i> ${res.message}</div>`;
        } else {
            resultDiv.innerHTML = `<div class="alert-error">${res.message}</div>`;
        }
    });

    document.getElementById("withdrawForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        const accNo = document.getElementById("withdrawAccount").value.trim();
        const amount = document.getElementById("withdrawAmount").value.trim();
        const resultDiv = document.getElementById("withdrawResult");

        const res = await callCppApi("/api/withdraw", { accNo, amount });
        if (res.ok) {
            this.reset();
            document.getElementById("withdrawPreview").textContent = "";
            resultDiv.innerHTML = `<div class="alert-success"><i class="fa-solid fa-circle-check"></i> ${res.message}</div>`;
        } else {
            resultDiv.innerHTML = `<div class="alert-error">${res.message}</div>`;
        }
    });

    document.getElementById("transferForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        const sender = parseInt(document.getElementById("senderAccount").value, 10);
        const receiver = parseInt(document.getElementById("receiverAccount").value, 10);
        const amount = parseFloat(document.getElementById("transferAmount").value);
        const resultDiv = document.getElementById("transferResult");

        const res = await callCppApi("/api/transfer", { sender, receiver, amount });
        if (res.ok) {
            const sAcc = findAccount(sender);
            const rAcc = findAccount(receiver);
            this.reset();
            document.getElementById("senderPreview").textContent = "";
            document.getElementById("receiverPreview").textContent = "";

            resultDiv.innerHTML = `
                <div class="receipt-card">
                    <h4><i class="fa-solid fa-circle-check"></i> Transfer Receipt — SUCCESS</h4>
                    <div class="receipt-row"><span>From</span><strong>${sAcc ? sAcc.name : ""} (#${sender})</strong></div>
                    <div class="receipt-row"><span>To</span><strong>${rAcc ? rAcc.name : ""} (#${receiver})</strong></div>
                    <div class="receipt-row"><span>Amount</span><strong>${formatPKR(amount)}</strong></div>
                    <div class="receipt-row"><span>Sender New Balance</span><strong>${sAcc ? formatPKR(sAcc.balance) : ""}</strong></div>
                    <div class="receipt-row"><span>Receiver New Balance</span><strong>${rAcc ? formatPKR(rAcc.balance) : ""}</strong></div>
                </div>
            `;
        } else {
            resultDiv.innerHTML = `<div class="alert-error">${res.message}</div>`;
        }
    });

    // ==================== BALANCE INQUIRY ====================
    document.getElementById("balanceForm").addEventListener("submit", function (e) {
        e.preventDefault();
        const accNo = parseInt(document.getElementById("balanceAccount").value, 10);
        const resultDiv = document.getElementById("balanceResult");

        const acc = findAccount(accNo);
        if (!acc) {
            resultDiv.innerHTML = `<div class="alert-error">Error: Account #${accNo} not found.</div>`;
        } else {
            resultDiv.innerHTML = `
                <div class="receipt-card">
                    <h4><i class="fa-solid fa-wallet"></i> Balance Statement</h4>
                    <div class="receipt-row"><span>Account Holder</span><strong>${acc.name} (#${acc.accNo})</strong></div>
                    <div class="receipt-row"><span>Current Balance</span><strong>${formatPKR(acc.balance)}</strong></div>
                </div>
            `;
        }
    });

    // ==================== TRANSACTION HISTORY ====================
    function renderTransactionsTable(filterAccNo = null) {
        const tbody = document.getElementById("transactionsTableBody");
        const countSpan = document.getElementById("transactionCount");
        const infoDiv = document.getElementById("historyAccountInfo");

        let filtered = transactions;
        if (filterAccNo) {
            const acc = findAccount(filterAccNo);
            if (!acc) {
                infoDiv.innerHTML = `<span style="color:#f87171;">Account #${filterAccNo} not found.</span>`;
                tbody.innerHTML = `<tr><td colspan="4">No transactions recorded.</td></tr>`;
                countSpan.textContent = "0 Transactions";
                return;
            }
            infoDiv.textContent = `Statement for ${acc.name} (Acc #${acc.accNo})`;
            filtered = transactions.filter(t => t.accNo === filterAccNo);
        } else {
            infoDiv.textContent = "Showing all system transactions (from transactions.txt)";
        }

        countSpan.textContent = `${filtered.length} Transaction(s)`;

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4">No transactions recorded for this account.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map((t, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>#${t.accNo}</td>
                <td>${t.type}</td>
                <td class="${t.type.includes("Withdraw") || t.type.includes("Out") ? "negative" : "positive"}">
                    ${formatPKR(t.amount)}
                </td>
            </tr>
        `).join("");
    }

    document.getElementById("searchHistoryBtn").addEventListener("click", function () {
        const val = document.getElementById("historyAccountNumber").value.trim();
        renderTransactionsTable(val ? parseInt(val, 10) : null);
    });

    // ==================== REFRESH DASHBOARD & VIRTUAL CARD ====================
    function refreshUI() {
        const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0);
        const totalDeposits = transactions
            .filter(t => t.type === "Deposit" || t.type === "Initial_Deposit")
            .reduce((sum, t) => sum + t.amount, 0);
        const totalWithdrawals = transactions
            .filter(t => t.type === "Withdrawal")
            .reduce((sum, t) => sum + t.amount, 0);

        document.getElementById("statTotalAccounts").textContent = accounts.length;
        document.getElementById("statTotalBalance").textContent = formatPKR(totalBalance);
        document.getElementById("statTotalDeposits").textContent = formatPKR(totalDeposits);
        document.getElementById("statTotalWithdrawals").textContent = formatPKR(totalWithdrawals);

        document.getElementById("cardTotalBalance").textContent = formatPKR(totalBalance);
        document.getElementById("cardAccountCount").textContent = `${String(accounts.length).padStart(2, "0")} / ${MAX_ACCOUNTS}`;

        const accountsBody = document.getElementById("accountsTableBody");
        document.getElementById("accountCount").textContent = `${accounts.length} Account(s)`;
        if (accounts.length === 0) {
            accountsBody.innerHTML = `<tr><td colspan="3">No accounts available.</td></tr>`;
        } else {
            accountsBody.innerHTML = accounts.map(acc => `
                <tr>
                    <td><strong>#${acc.accNo}</strong></td>
                    <td>${acc.name}</td>
                    <td class="positive">${formatPKR(acc.balance)}</td>
                </tr>
            `).join("");
        }

        const recentBody = document.getElementById("recentTransactionsBody");
        const recent = [...transactions].reverse().slice(0, 5);
        if (recent.length === 0) {
            recentBody.innerHTML = `<tr><td colspan="4">No recent transactions yet.</td></tr>`;
        } else {
            recentBody.innerHTML = recent.map(t => {
                const isOut = t.type.includes("Withdraw") || t.type.includes("Out");
                return `
                    <tr>
                        <td>${t.type}</td>
                        <td>#${t.accNo}</td>
                        <td class="${isOut ? "negative" : "positive"}">
                            ${isOut ? "- " : "+ "}${formatPKR(t.amount)}
                        </td>
                        <td><span class="status success">Completed</span></td>
                    </tr>
                `;
            }).join("");
        }
    }
});