
document.addEventListener("DOMContentLoaded", async () => {
    const db = window.db;

    const tableBody = document.getElementById("usersTableBody");
    const searchInput = document.getElementById("userSearch");
    const refreshButton = document.getElementById("refreshUsers");
    const message = document.getElementById("usersMessage");

    const totalUsers = document.getElementById("totalUsers");
    const activeUsers = document.getElementById("activeUsers");
    const inactiveUsers = document.getElementById("inactiveUsers");

    let currentUser = null;
    let currentProfile = null;
    let users = [];

    const allowedRoles = [
        "super_admin",
        "church_admin"
    ];

    function showMessage(text, error = false) {
        message.textContent = text;
        message.style.display = "block";
        message.style.color = error ? "#991b1b" : "#166534";
        message.style.background = error ? "#fee2e2" : "#dcfce7";
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    async function checkAccess() {
        if (!db) {
            showMessage("Supabase connection not found. Check config.js.", true);
            return false;
        }

        const { data: authData, error: authError } =
            await db.auth.getUser();

        if (authError || !authData.user) {
            window.location.href = "index.html";
            return false;
        }

        currentUser = authData.user;

        const { data: profile, error } = await db
            .from("user_profiles")
            .select("*")
            .eq("user_id", currentUser.id)
            .single();

        if (error || !profile || !profile.is_active) {
            showMessage("Active user profile not found.", true);
            return false;
        }

        currentProfile = profile;

        if (!allowedRoles.includes(profile.role)) {
            showMessage("You do not have permission to manage users.", true);
            return false;
        }

        return true;
    }

    async function loadUsers() {
        tableBody.innerHTML = `
            <tr><td colspan="6">Loading users...</td></tr>
        `;

        const { data, error } = await db
            .from("user_profiles")
            .select("user_id, full_name, username, phone_number, role, is_active")
            .order("full_name", { ascending: true });

        if (error) {
            console.error(error);
            showMessage("Unable to load users: " + error.message, true);
            tableBody.innerHTML = `
                <tr><td colspan="6">Unable to load users.</td></tr>
            `;
            return;
        }

        users = data || [];

        updateStatistics();
        displayUsers(users);
    }

    function updateStatistics() {
        const active = users.filter(user => user.is_active === true).length;
        const inactive = users.length - active;

        totalUsers.textContent = users.length;
        activeUsers.textContent = active;
        inactiveUsers.textContent = inactive;
    }

    function displayUsers(list) {
        if (!list.length) {
            tableBody.innerHTML = `
                <tr><td colspan="6">No users found.</td></tr>
            `;
            return;
        }

        tableBody.innerHTML = list.map(user => {
            const isSelf = user.user_id === currentUser.id;

            const status = user.is_active
                ? `<span class="status active-status">Active</span>`
                : `<span class="status inactive-status">Inactive</span>`;

            const roleOptions = [
                ["super_admin", "Super Admin"],
                ["church_admin", "Church Admin"],
                ["secretary", "Secretary"]
            ];

            const roleSelect = `
                <select class="role-select"
                    data-id="${escapeHTML(user.user_id)}"
                    ${isSelf ? "disabled" : ""}>
                    ${roleOptions.map(([value, label]) => `
                        <option value="${value}"
                            ${user.role === value ? "selected" : ""}>
                            ${label}
                        </option>
                    `).join("")}
                </select>
            `;

            return `
                <tr>
                    <td>${escapeHTML(user.full_name || "-")}</td>
                    <td>${escapeHTML(user.username || "-")}</td>
                    <td>${escapeHTML(user.phone_number || "-")}</td>
                    <td>${roleSelect}</td>
                    <td>${status}</td>
                    <td>
                        <button
                            class="action-btn toggle-status"
                            data-id="${escapeHTML(user.user_id)}"
                            ${isSelf ? "disabled" : ""}>
                            ${user.is_active ? "Deactivate" : "Activate"}
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    async function logActivity(action, details, userId) {
        const { error } = await db
            .from("activity_logs")
            .insert([{
                user_id: currentUser.id,
                user_name: currentProfile.full_name || currentUser.email,
                action,
                module: "users",
                description: details,
                record_id: String(userId)
            }]);

        if (error) {
            console.error("Activity log error:", error.message);
        }
    }

    // Change user role
    tableBody.addEventListener("change", async event => {
        const select = event.target.closest(".role-select");
        if (!select) return;

        const userId = select.dataset.id;
        const newRole = select.value;

        const user = users.find(item => item.user_id === userId);
        if (!user || user.user_id === currentUser.id) return;

        const oldRole = user.role;
        select.disabled = true;

        const { error } = await db
            .from("user_profiles")
            .update({ role: newRole })
            .eq("user_id", userId);

        if (error) {
            showMessage("Role update failed: " + error.message, true);
            select.value = oldRole;
            select.disabled = false;
            return;
        }

        await logActivity(
            "User Role Updated",
            `${user.full_name}: ${oldRole} to ${newRole}`,
            userId
        );

        showMessage("User role updated successfully.");
        await loadUsers();
    });

    // Activate or deactivate user
    tableBody.addEventListener("click", async event => {
        const button = event.target.closest(".toggle-status");
        if (!button) return;

        const userId = button.dataset.id;
        const user = users.find(item => item.user_id === userId);

        if (!user || user.user_id === currentUser.id) return;

        const newStatus = !user.is_active;

        const confirmed = confirm(
            `Are you sure you want to ${newStatus ? "activate" : "deactivate"} ${user.full_name}?`
        );

        if (!confirmed) return;

        button.disabled = true;

        const { error } = await db
            .from("user_profiles")
            .update({ is_active: newStatus })
            .eq("user_id", userId);

        if (error) {
            showMessage("Status update failed: " + error.message, true);
            button.disabled = false;
            return;
        }

        await logActivity(
            newStatus ? "User Activated" : "User Deactivated",
            `${user.full_name} account status changed`,
            userId
        );

        showMessage("User status updated successfully.");
        await loadUsers();
    });

    // Search users
    searchInput.addEventListener("input", () => {
        const keyword = searchInput.value.toLowerCase().trim();

        const filtered = users.filter(user =>
            [
                user.full_name,
                user.username,
                user.phone_number,
                user.role
            ].some(value =>
                String(value || "").toLowerCase().includes(keyword)
            )
        );

        displayUsers(filtered);
    });

    refreshButton.addEventListener("click", loadUsers);

    // Initialize
    const permitted = await checkAccess();

    if (permitted) {
        await loadUsers();
    }
});
