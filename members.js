
const db = window.db;

const form = document.getElementById("memberForm");
const message = document.getElementById("memberMessage");
const saveButton = document.getElementById("saveMember");
const tableBody = document.getElementById("membersTableBody");
const searchInput = document.getElementById("memberSearch");
const memberCount = document.getElementById("memberCount");
const cancelEdit = document.getElementById("cancelEdit");

let editingMemberId = null;
let allMembers = [];

const fields = [
    "first_name", "father_name", "grandfather_name",
    "gender", "birth_date", "phone", "address",
    "marital_status", "accepted_christ_date", "baptism_date",
    "education_level", "occupation", "department",
    "number_of_children", "relationship", "registration_date",
    "emergency_contact_name", "emergency_contact_phone"
];

function showMessage(text, color = "green") {
    message.textContent = text;
    message.style.color = color;
}

function resetForm() {
    form.reset();
    editingMemberId = null;
    saveButton.textContent = "SAVE MEMBER";
    cancelEdit.style.display = "none";

    document.getElementById("registration_date").value =
        new Date().toISOString().split("T")[0];

    showMessage("");
}

function getMemberData() {
    const member = {};

    fields.forEach(id => {
        const element = document.getElementById(id);
        member[id] = element.value.trim() || null;
    });

    member.number_of_children =
        Number(document.getElementById("number_of_children").value || 0);

    member.is_family_head =
        document.getElementById("is_family_head").checked;

    return member;
}

// Display registered members
async function loadMembers() {
    tableBody.textContent = "Loading members...";

    const { data, error } = await db
        .from("members")
        .select("*")
        .order("registration_date", { ascending: false });

    if (error) {
        tableBody.textContent = "Unable to load members.";
        memberCount.textContent = error.message;
        return;
    }

    allMembers = data || [];
    displayMembers(allMembers);
}

// Display table safely
function displayMembers(members) {
    tableBody.replaceChildren();

    memberCount.textContent =
        "Total Registered Members: " + members.length;

    if (members.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 5;
        cell.textContent = "No members found.";
        cell.style.padding = "15px";

        row.appendChild(cell);
        tableBody.appendChild(row);
        return;
    }

    members.forEach(member => {
        const row = document.createElement("tr");

        const name = [
            member.first_name,
            member.father_name,
            member.grandfather_name
        ].filter(Boolean).join(" ");

        [name, member.gender || "-", member.phone || "-",
         member.membership_status || "-"].forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value;
            cell.style.padding = "12px";
            cell.style.borderBottom = "1px solid #ddd";
            row.appendChild(cell);
        });

        const actions = document.createElement("td");
        actions.style.padding = "10px";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.textContent = "EDIT";
        editButton.style.marginRight = "6px";
        editButton.addEventListener("click", () => editMember(member));

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "DELETE";
        deleteButton.style.background = "#dc2626";
        deleteButton.style.color = "white";
        deleteButton.style.padding = "7px";
        deleteButton.addEventListener("click", () => deleteMember(member));

        actions.append(editButton, deleteButton);
        row.appendChild(actions);
        tableBody.appendChild(row);
    });
}

// Search members
searchInput.addEventListener("input", () => {
    const query = searchInput.value.toLowerCase().trim();

    const filtered = allMembers.filter(member => {
        const searchable = [
            member.first_name,
            member.father_name,
            member.grandfather_name,
            member.phone,
            member.address
        ].join(" ").toLowerCase();

        return searchable.includes(query);
    });

    displayMembers(filtered);
});

// Edit member
function editMember(member) {
    editingMemberId = member.member_id;

    fields.forEach(id => {
        const element = document.getElementById(id);
        element.value = member[id] ?? "";
    });

    document.getElementById("is_family_head").checked =
        Boolean(member.is_family_head);

    saveButton.textContent = "UPDATE MEMBER";
    cancelEdit.style.display = "inline-block";

    showMessage("Editing member: " + member.first_name, "blue");

    form.scrollIntoView({ behavior: "smooth" });
}

// Cancel editing
cancelEdit.addEventListener("click", resetForm);

// Save new member or update existing member
form.addEventListener("submit", async event => {
    event.preventDefault();

    saveButton.disabled = true;
    saveButton.textContent = "SAVING...";

    try {
        const { data: { user }, error: authError } =
            await db.auth.getUser();

        if (authError || !user) {
            throw new Error("Please login first.");
        }

        const { data: profile, error: profileError } = await db
            .from("user_profiles")
            .select("role, is_active")
            .eq("user_id", user.id)
            .single();

        if (profileError || !profile || !profile.is_active) {
            throw new Error("Active user profile not found.");
        }

        if (!["super_admin", "church_admin", "secretary"]
            .includes(profile.role)) {
            throw new Error("You do not have permission.");
        }

        const member = getMemberData();

        member.membership_status = "Active";

        let result;

        if (editingMemberId) {
            result = await db
                .from("members")
                .update(member)
                .eq("member_id", editingMemberId);
        } else {
            result = await db
                .from("members")
                .insert(member);
        }

        if (result.error) throw result.error;

        showMessage(
            editingMemberId
                ? "Member updated successfully!"
                : "Member registered successfully!"
        );

        resetForm();
        await loadMembers();

    } catch (error) {
        showMessage(error.message, "red");
    } finally {
        saveButton.disabled = false;
        saveButton.textContent =
            editingMemberId ? "UPDATE MEMBER" : "SAVE MEMBER";
    }
});

// Delete member
async function deleteMember(member) {
    const confirmed = confirm(
        "Are you sure you want to delete this member?"
    );

    if (!confirmed) return;

    try {
        const { data: { user } } = await db.auth.getUser();

        if (!user) throw new Error("Please login first.");

        const { data: profile } = await db
            .from("user_profiles")
            .select("role, is_active")
            .eq("user_id", user.id)
            .single();

        if (!profile || !profile.is_active ||
            !["super_admin", "church_admin"].includes(profile.role)) {
            throw new Error("You do not have permission to delete.");
        }

        const { error } = await db
            .from("members")
            .delete()
            .eq("member_id", member.member_id);

        if (error) throw error;

        showMessage("Member deleted successfully!");
        await loadMembers();

    } catch (error) {
        showMessage(error.message, "red");
    }
}

// Start
async function initializeMembers() {
    if (!db) {
        showMessage("Database connection failed.", "red");
        return;
    }

    const { data: { user }, error } = await db.auth.getUser();

    if (error || !user) {
        window.location.replace("index.html");
        return;
    }

    await loadMembers();
}

initializeMembers();
