
document.addEventListener("DOMContentLoaded", async () => {

    const db = window.db;

    if (!db) {
        alert("Database connection not found. Check config.js.");
        return;
    }

    const familyForm = document.getElementById("familyForm");
    const familyNameInput = document.getElementById("family_name");
    const familyAddressInput = document.getElementById("address");
    const familyTable = document.getElementById("familiesTableBody");
    const searchInput = document.getElementById("familySearch");
    const message = document.getElementById("familyMessage");
    const saveButton = document.getElementById("saveFamily");
    const cancelButton = document.getElementById("cancelFamilyEdit");

    let currentUser = null;
    let currentProfile = null;
    let editingFamilyId = null;
    let allFamilies = [];

    // =========================
    // MESSAGE
    // =========================

    function showMessage(text, type = "success") {
        if (!message) return;

        message.textContent = text;
        message.style.color =
            type === "error" ? "#dc2626" : "#15803d";
    }

    // =========================
    // HTML SECURITY
    // =========================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    // =========================
    // AUTHENTICATION
    // =========================

    async function checkAccess() {

        const { data: { user }, error: authError } =
            await db.auth.getUser();

        if (authError || !user) {
            window.location.href = "index.html";
            return false;
        }

        const { data: profile, error } = await db
            .from("user_profiles")
            .select("full_name, role, is_active")
            .eq("user_id", user.id)
            .single();

        if (error || !profile || !profile.is_active) {
            alert("Access denied. Contact administrator.");
            window.location.href = "index.html";
            return false;
        }

        const allowedRoles = [
            "super_admin",
            "church_admin",
            "secretary"
        ];

        if (!allowedRoles.includes(profile.role)) {
            alert("You do not have permission to manage families.");
            window.location.href = "dashboard.html";
            return false;
        }

        currentUser = user;
        currentProfile = profile;

        return true;
    }

    // =========================
    // ACTIVITY LOG
    // =========================

    async function logActivity(action, description, recordId = null) {

        try {

            const { error } = await db
                .from("activity_logs")
                .insert({
                    user_id: currentUser.id,
                    user_name: currentProfile.full_name ||
                        currentUser.email || "User",
                    action: action,
                    module: "families",
                    description: description,
                    record_id: recordId ? String(recordId) : null
                });

            if (error) {
                console.error("Activity log error:", error.message);
            }

        } catch (error) {
            console.error("Activity logging error:", error);
        }
    }

    // =========================
    // RESET FORM
    // =========================

    function resetForm() {

        familyForm?.reset();

        editingFamilyId = null;

        if (saveButton) {
            saveButton.textContent = "Save Family";
            saveButton.disabled = false;
        }

        if (cancelButton) {
            cancelButton.style.display = "none";
        }

        showMessage("");
    }

    cancelButton?.addEventListener("click", resetForm);

    // =========================
    // LOAD FAMILIES
    // =========================

    async function loadFamilies() {

        if (!familyTable) return;

        familyTable.innerHTML = `
            <tr>
                <td colspan="5">Loading families...</td>
            </tr>
        `;

        const { data, error } = await db
            .from("families")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {

            console.error(error);

            familyTable.innerHTML = `
                <tr>
                    <td colspan="5">Unable to load families.</td>
                </tr>
            `;

            showMessage(error.message, "error");
            return;
        }

        allFamilies = data || [];

        renderFamilies(allFamilies);
    }

    // =========================
    // DISPLAY FAMILIES
    // =========================

    function renderFamilies(families) {

        if (!familyTable) return;

        const search = searchInput?.value
            ?.toLowerCase()
            .trim() || "";

        const filtered = families.filter(family => {

            const name = (family.family_name || "").toLowerCase();
            const address = (family.address || "").toLowerCase();

            return name.includes(search) ||
                address.includes(search);
        });

        familyTable.innerHTML = "";

        if (!filtered.length) {

            familyTable.innerHTML = `
                <tr>
                    <td colspan="5">No families found.</td>
                </tr>
            `;

            return;
        }

        filtered.forEach((family, index) => {

            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${index + 1}</td>

                <td>${escapeHTML(family.family_name)}</td>

                <td>${escapeHTML(family.address || "-")}</td>

                <td>
                    ${family.created_at
                        ? new Date(family.created_at).toLocaleDateString()
                        : "-"}
                </td>

                <td>
                    <button type="button"
                        class="edit-family"
                        data-id="${escapeHTML(family.family_id)}">
                        Edit
                    </button>

                    <button type="button"
                        class="delete-family"
                        data-id="${escapeHTML(family.family_id)}">
                        Delete
                    </button>
                </td>
            `;

            familyTable.appendChild(row);
        });

        // EDIT BUTTONS

        familyTable.querySelectorAll(".edit-family")
            .forEach(button => {

                button.addEventListener("click", () => {
                    editFamily(button.dataset.id);
                });

            });

        // DELETE BUTTONS

        familyTable.querySelectorAll(".delete-family")
            .forEach(button => {

                button.addEventListener("click", () => {
                    deleteFamily(button.dataset.id);
                });

            });
    }

    // =========================
    // SEARCH
    // =========================

    searchInput?.addEventListener("input", () => {
        renderFamilies(allFamilies);
    });

    // =========================
    // SAVE / UPDATE FAMILY
    // =========================

    familyForm?.addEventListener("submit", async event => {

        event.preventDefault();

        const familyName = familyNameInput.value.trim();
        const address = familyAddressInput.value.trim();

        if (!familyName) {
            showMessage("Please enter family name.", "error");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {

            const familyData = {
                family_name: familyName,
                address: address || null
            };

            if (editingFamilyId) {

                const { error } = await db
                    .from("families")
                    .update(familyData)
                    .eq("family_id", editingFamilyId);

                if (error) throw error;

                await logActivity(
                    "Family Updated",
                    `Updated family information: ${familyName}`,
                    editingFamilyId
                );

                showMessage("Family updated successfully.");

            } else {

                const { data, error } = await db
                    .from("families")
                    .insert(familyData)
                    .select()
                    .single();

                if (error) throw error;

                await logActivity(
                    "Family Registered",
                    `Registered new family: ${familyName}`,
                    data.family_id
                );

                showMessage("Family registered successfully.");
            }

            resetForm();
            await loadFamilies();

        } catch (error) {

            console.error("Family save error:", error);

            showMessage(error.message || "Unable to save family.", "error");

        } finally {

            saveButton.disabled = false;

            saveButton.textContent = editingFamilyId
                ? "Update Family"
                : "Save Family";
        }
    });

    // =========================
    // EDIT FAMILY
    // =========================

    async function editFamily(familyId) {

        const family = allFamilies.find(
            item => item.family_id === familyId
        );

        if (!family) {
            showMessage("Family not found.", "error");
            return;
        }

        editingFamilyId = familyId;

        familyNameInput.value = family.family_name || "";
        familyAddressInput.value = family.address || "";

        saveButton.textContent = "Update Family";

        if (cancelButton) {
            cancelButton.style.display = "inline-block";
        }

        showMessage("Editing family information.");

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    // =========================
    // DELETE FAMILY
    // =========================

    async function deleteFamily(familyId) {

        const family = allFamilies.find(
            item => item.family_id === familyId
        );

        if (!family) return;

        const confirmed = confirm(
            `Delete family "${family.family_name}"?`
        );

        if (!confirmed) return;

        try {

            // Check whether family has members

            const { data: members, error: memberError } = await db
                .from("members")
                .select("member_id")
                .eq("family_id", familyId);

            if (memberError) throw memberError;

            if (members && members.length > 0) {

                alert(
                    "This family has registered members. " +
                    "Remove or reassign its members before deleting the family."
                );

                return;
            }

            const { error } = await db
                .from("families")
                .delete()
                .eq("family_id", familyId);

            if (error) throw error;

            await logActivity(
                "Family Deleted",
                `Deleted family: ${family.family_name}`,
                familyId
            );

            showMessage("Family deleted successfully.");

            await loadFamilies();

        } catch (error) {

            console.error("Family delete error:", error);

            showMessage(error.message || "Unable to delete family.", "error");
        }
    }

    // =========================
    // INITIALIZE
    // =========================

    const authorized = await checkAccess();

    if (!authorized) return;

    await loadFamilies();

});
