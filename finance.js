
document.addEventListener("DOMContentLoaded", async () => {
    const db = window.db;

    // HTML elements
    const financeForm = document.getElementById("financeForm");
    const transactionType = document.getElementById("transaction_type");
    const category = document.getElementById("category");
    const amount = document.getElementById("amount");
    const transactionDate = document.getElementById("transaction_date");
    const reference = document.getElementById("reference");
    const description = document.getElementById("description");
    const saveButton = document.getElementById("saveTransaction");
    const message = document.getElementById("financeMessage");
    const searchInput = document.getElementById("financeSearch");
    const tableBody = document.getElementById("financeTableBody");

    const totalIncomeElement = document.getElementById("totalIncome");
    const totalExpensesElement = document.getElementById("totalExpenses");
    const currentBalanceElement = document.getElementById("currentBalance");

    let currentUser = null;
    let currentProfile = null;
    let allTransactions = [];

    const allowedRoles = [
        "super_admin",
        "church_admin",
        "secretary"
    ];

    // Show messages
    function showMessage(text, type = "success") {
        if (!message) return;

        message.textContent = text;
        message.style.color = type === "error" ? "#dc2626" : "#15803d";
        message.style.display = "block";
    }

    // Local date
    function getToday() {
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, "0");
        const day = String(today.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    // Currency formatting
    function formatMoney(value) {
        return Number(value || 0).toLocaleString("en-ET", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " ETB";
    }

    // Prevent HTML injection
    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    // Activity log
    async function logActivity(action, details, recordId = null) {
        const { error } = await db
            .from("activity_logs")
            .insert([{
                user_id: currentUser.id,
                user_name: currentProfile.full_name || currentUser.email,
                action: action,
                module: "finance",
                description: details,
                record_id: recordId ? String(recordId) : null
            }]);

        if (error) {
            console.error("Activity log error:", error.message);
        }
    }

    // Check login and user permission
    async function checkUserAccess() {
        const { data: authData, error: authError } =
            await db.auth.getUser();

        if (authError || !authData.user) {
            window.location.href = "index.html";
            return false;
        }

        currentUser = authData.user;

        const { data: profile, error: profileError } = await db
            .from("user_profiles")
            .select("*")
            .eq("user_id", currentUser.id)
            .single();

        if (profileError || !profile || !profile.is_active) {
            alert("Your account is inactive or profile was not found.");
            await db.auth.signOut();
            window.location.href = "index.html";
            return false;
        }

        currentProfile = profile;

        if (!allowedRoles.includes(profile.role)) {
            alert("You do not have permission to access Finance.");
            window.location.href = "dashboard.html";
            return false;
        }

        return true;
    }

    // Load financial transactions
    async function loadTransactions() {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7">Loading transactions...</td>
            </tr>
        `;

        const { data, error } = await db
            .from("finance_transactions")
            .select("*")
            .order("transaction_date", { ascending: false })
            .order("created_at", { ascending: false });

        if (error) {
            console.error(error);
            showMessage("Failed to load transactions: " + error.message, "error");
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7">Could not load transactions.</td>
                </tr>
            `;
            return;
        }

        allTransactions = data || [];
        updateStatistics();
        displayTransactions(allTransactions);
    }

    // Calculate income, expenses and balance
    function updateStatistics() {
        const income = allTransactions
            .filter(item => item.transaction_type === "income")
            .reduce((sum, item) => sum + Number(item.amount), 0);

        const expenses = allTransactions
            .filter(item => item.transaction_type === "expense")
            .reduce((sum, item) => sum + Number(item.amount), 0);

        const balance = income - expenses;

        totalIncomeElement.textContent = formatMoney(income);
        totalExpensesElement.textContent = formatMoney(expenses);
        currentBalanceElement.textContent = formatMoney(balance);
    }

    // Display transactions
    function displayTransactions(transactions) {
        if (!transactions.length) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7">No financial transactions found.</td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = transactions.map(item => {
            const typeLabel =
                item.transaction_type === "income" ? "Income" : "Expense";

            const typeColor =
                item.transaction_type === "income" ? "#15803d" : "#dc2626";

            const sign =
                item.transaction_type === "income" ? "+" : "-";

            return `
                <tr>
                    <td>${escapeHTML(item.transaction_date)}</td>
                    <td>
                        <span style="color:${typeColor};font-weight:600;">
                            ${typeLabel}
                        </span>
                    </td>
                    <td>${escapeHTML(item.category)}</td>
                    <td style="font-weight:600;color:${typeColor};">
                        ${sign}${formatMoney(item.amount)}
                    </td>
                    <td>${escapeHTML(item.reference || "-")}</td>
                    <td>${escapeHTML(item.description || "-")}</td>
                    <td>
                        <button
                            type="button"
                            class="delete-transaction"
                            data-id="${escapeHTML(item.id)}"
                            style="background:#dc2626;color:white;border:0;padding:7px 12px;border-radius:6px;cursor:pointer;">
                            Delete
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    // Save transaction
    financeForm.addEventListener("submit", async event => {
        event.preventDefault();

        const transactionAmount = Number(amount.value);

        if (!transactionType.value || !category.value ||
            !transactionDate.value || !Number.isFinite(transactionAmount) ||
            transactionAmount <= 0) {
            showMessage("Please enter valid transaction information.", "error");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        const transaction = {
            transaction_type: transactionType.value,
            category: category.value,
            amount: transactionAmount,
            transaction_date: transactionDate.value,
            reference: reference.value.trim() || null,
            description: description.value.trim() || null,
            created_by: currentUser.id
        };

        const { data, error } = await db
            .from("finance_transactions")
            .insert([transaction])
            .select()
            .single();

        saveButton.disabled = false;
        saveButton.textContent = "Save Transaction";

        if (error) {
            console.error(error);
            showMessage("Unable to save transaction: " + error.message, "error");
            return;
        }

        await logActivity(
            transaction.transaction_type === "income"
                ? "Income Registered"
                : "Expense Registered",
            `${transaction.category}: ${formatMoney(transaction.amount)}`,
            data.id
        );

        showMessage("Transaction saved successfully.");

        financeForm.reset();
        transactionDate.value = getToday();

        await loadTransactions();
    });

    // Search transactions
    if (searchInput) {
        searchInput.addEventListener("input", () => {
            const keyword = searchInput.value.toLowerCase().trim();

            const filtered = allTransactions.filter(item => {
                return [
                    item.transaction_type,
                    item.category,
                    item.reference,
                    item.description,
                    item.transaction_date
                ].some(value =>
                    String(value || "").toLowerCase().includes(keyword)
                );
            });

            displayTransactions(filtered);
        });
    }

    // Delete transaction
    tableBody.addEventListener("click", async event => {
        const deleteButton = event.target.closest(".delete-transaction");

        if (!deleteButton) return;

        const transactionId = deleteButton.dataset.id;

        const transaction = allTransactions.find(
            item => String(item.id) === String(transactionId)
        );

        if (!transaction) return;

        const confirmed = confirm(
            "Are you sure you want to delete this transaction?"
        );

        if (!confirmed) return;

        deleteButton.disabled = true;
        deleteButton.textContent = "Deleting...";

        const { error } = await db
            .from("finance_transactions")
            .delete()
            .eq("id", transactionId);

        if (error) {
            console.error(error);
            showMessage("Unable to delete: " + error.message, "error");
            deleteButton.disabled = false;
            deleteButton.textContent = "Delete";
            return;
        }

        await logActivity(
            "Transaction Deleted",
            `${transaction.category}: ${formatMoney(transaction.amount)}`,
            transaction.id
        );

        showMessage("Transaction deleted successfully.");
        await loadTransactions();
    });

    // Start finance module
    async function initializeFinance() {
        if (!db) {
            showMessage("Supabase connection was not found. Check config.js.", "error");
            return;
        }

        const accessGranted = await checkUserAccess();

        if (!accessGranted) return;

        transactionDate.value = getToday();

        await loadTransactions();
    }

    await initializeFinance();
});

