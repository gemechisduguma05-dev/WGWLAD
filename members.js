
const db = window.db;

const form = document.getElementById("memberForm");
const message = document.getElementById("memberMessage");
const saveButton = document.getElementById("saveMember");
const tableBody = document.getElementById("membersTableBody");
const searchInput = document.getElementById("memberSearch");
const memberCount = document.getElementById("memberCount");
const cancelEdit = document.getElementById("cancelEdit");

const spouseSection = document.getElementById("spouseSection");
const childrenContainer = document.getElementById("childrenContainer");

let editingMemberId = null;
let allMembers = [];

const fields = [
    "first_name", "father_name", "grandfather_name",
    "gender", "birth_date", "phone", "address",
    "marital_status", "accepted_christ_date", "baptism_date",
    "education_level", "occupation", "department",
    "relationship", "registration_date",
    "emergency_contact_name", "emergency_contact_phone"
];

const spouseFields = [
    "wife_first_name", "wife_father_name",
    "wife_grandfather_name", "wife_birth_date",
    "wife_phone", "wife_address", "wife_education",
    "wife_occupation", "wife_accepted_christ_date",
    "wife_baptism_date"
];

function value(id) {
    return document.getElementById(id).value.trim() || null;
}

function showMessage(text, color = "green") {
    message.textContent = text;
    message.style.color = color;
}

function showView(view) {
    const registration = view === "registration";

    document.getElementById("registrationView")
        .classList.toggle("hidden", !registration);

    document.getElementById("membersFileView")
        .classList.toggle("hidden", registration);

    document.getElementById("registrationTab")
        .classList.toggle("active", registration);

    document.getElementById("membersFileTab")
        .classList.toggle("active", !registration);

    if (!registration) loadMembers();
}

document.getElementById("registrationTab").addEventListener("click", () => {
    showView("registration");
});

document.getElementById("membersFileTab").addEventListener("click", () => {
    showView("members");
});

document.getElementById("marital_status").addEventListener("change", () => {
    const married = value("marital_status") === "Married";
    spouseSection.classList.toggle("hidden", !married);

    document.getElementById("wife_first_name").required = married;
    document.getElementById("wife_father_name").required = married;
});

// Add child form
function addChildForm(child = {}) {
    const card = document.createElement("div");
    card.className = "child-card";

    const heading = document.createElement("h4");
    heading.textContent = "Child Information";
    card.appendChild(heading);

    const grid = document.createElement("div");
    grid.className = "member-grid";

    const definitions = [
        ["full_name", "Full Name", "text"],
        ["gender", "Gender", "select"],
        ["birth_date", "Birth Date", "date"],
        ["education_level", "Education Level", "text"]
    ];

    definitions.forEach(([field, label, type]) => {
        const wrapper = document.createElement("div");
        wrapper.className = "member-field";

        const labelElement = document.createElement("label");
        labelElement.textContent = label;

        let input;

        if (type === "select") {
            input = document.createElement("select");

            [
                ["", "Select Gender"],
                ["Male", "Male"],
                ["Female", "Female"]
            ].forEach(([val, text]) => {
                const option = document.createElement("option");
                option.value = val;
                option.textContent = text;
                input.appendChild(option);
            });
        } else {
            input = document.createElement("input");
            input.type = type;
        }

        input.dataset.field = field;
        input.value = child[field] || "";

        if (field === "full_name") input.required = true;

        wrapper.append(labelElement, input);
        grid.appendChild(wrapper);
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "REMOVE CHILD";
    remove.className = "action-button remove-child";
    remove.addEventListener("click", () => card.remove());

    card.append(grid, remove);
    childrenContainer.appendChild(card);
}

document.getElementById("addChild").addEventListener("click", () => {
    addChildForm();
});

function getChildrenData() {
    return [...childrenContainer.querySelectorAll(".child-card")]
        .map(card => {
            const child = {};

            card.querySelectorAll("[data-field]").forEach(input => {
                child[input.dataset.field] = input.value.trim() || null;
            });

            return child;
        });
}

function getMemberData() {
    const member = {};

    fields.forEach(id => {
        member[id] = value(id);
    });

    member.number_of_children = getChildrenData().length;
    member.is_family_head =
        document.getElementById("is_family_head").checked;

    member.membership_status = "Active";

    return member;
}

function getSpouseData(memberId) {
    const spouse = { member_id: memberId };

    spouse.full_name = [
        value("wife_first_name"),
        value("wife_father_name"),
        value("wife_grandfather_name")
    ].filter(Boolean).join(" ");

    spouse.birth_date = value("wife_birth_date");
    spouse.phone = value("wife_phone");
    spouse.address = value("wife_address");
    spouse.education_level = value("wife_education");
    spouse.occupation = value("wife_occupation");
    spouse.accepted_christ_date = value("wife_accepted_christ_date");
    spouse.baptism_date = value("wife_baptism_date");

    return spouse;
}

function resetForm() {
    form.reset();
    childrenContainer.replaceChildren();

    editingMemberId = null;
    saveButton.textContent = "SAVE MEMBER";
    cancelEdit.classList.add("hidden");

    spouseSection.classList.add("hidden");
    document.getElementById("wife_first_name").required = false;
    document.getElementById("wife_father_name").required = false;

    document.getElementById("registration_date").value =
        new Date().toISOString().split("T")[0];

    showMessage("");
}

// Load members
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

function displayMembers(members) {
    tableBody.replaceChildren();
    memberCount.textContent = "Total Registered Members: " + members.length;

    if (!members.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 5;
        cell.textContent = "No members found.";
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
         member.membership_status || "-"].forEach(item => {
            const cell = document.createElement("td");
            cell.textContent = item;
            row.appendChild(cell);
        });

        const actions = document.createElement("td");

        const edit = document.createElement("button");
        edit.type = "button";
        edit.textContent = "EDIT";
        edit.className = "edit-button";
        edit.addEventListener("click", () => editMember(member));

        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "DELETE";
        remove.className = "delete-button";
        remove.addEventListener("click", () => deleteMember(member));

        actions.append(edit, remove);
        row.appendChild(actions);
        tableBody.appendChild(row);
    });
}

// Search
searchInput.addEventListener("input", () => {
    const query = searchInput.value.toLowerCase().trim();

    const filtered = allMembers.filter(member => {
        const text = [
            member.first_name, member.father_name,
            member.grandfather_name, member.phone, member.address
        ].join(" ").toLowerCase();

        return text.includes(query);
    });

    displayMembers(filtered);
});

// Edit member and load related information
async function editMember(member) {
    editingMemberId = member.member_id;

    fields.forEach(id => {
        document.getElementById(id).value = member[id] ?? "";
    });

    document.getElementById("is_family_head").checked =
        Boolean(member.is_family_head);

    childrenContainer.replaceChildren();

    if (member.marital_status === "Married") {
        spouseSection.classList.remove("hidden");

        const { data: spouse, error: spouseError } = await db
            .from("spouses")
            .select("*")
            .eq("member_id", member.member_id)
            .maybeSingle();

        if (spouseError) {
            showMessage("Could not load wife information: " + spouseError.message, "red");
            return;
        }

        if (spouse) {
            const parts = (spouse.full_name || "").split(" ");

            document.getElementById("wife_first_name").value = parts[0] || "";
            document.getElementById("wife_father_name").value = parts[1] || "";
            document.getElementById("wife_grandfather_name").value =
                parts.slice(2).join(" ");

            document.getElementById("wife_birth_date").value = spouse.birth_date || "";
            document.getElementById("wife_phone").value = spouse.phone || "";
            document.getElementById("wife_address").value = spouse.address || "";
            document.getElementById("wife_education").value = spouse.education_level || "";
            document.getElementById("wife_occupation").value = spouse.occupation || "";
            document.getElementById("wife_accepted_christ_date").value =
                spouse.accepted_christ_date || "";
            document.getElementById("wife_baptism_date").value =
                spouse.baptism_date || "";
        }
    } else {
        spouseSection.classList.add("hidden");
    }

    const { data: children, error: childrenError } = await db
        .from("children")
        .select("*")
        .eq("member_id", member.member_id);

    if (childrenError) {
        showMessage("Could not load children: " + childrenError.message, "red");
        return;
    }

    (children || []).forEach(child => addChildForm(child));

    saveButton.textContent = "UPDATE MEMBER";
    cancelEdit.classList.remove("hidden");

    showView("registration");
    showMessage("Editing member: " + member.first_name, "blue");
    form.scrollIntoView({ behavior: "smooth" });
}

cancelEdit.addEventListener("click", resetForm);

// Save and update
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

        if (!["super_admin", "church_admin", "secretary"].includes(profile.role)) {
            throw new Error("You do not have permission.");
        }

        const member = getMemberData();
        const children = getChildrenData();

        if (member.marital_status === "Married") {
            if (!value("wife_first_name") || !value("wife_father_name")) {
                throw new Error("Please enter the wife's first name and father name.");
            }
        }

        let memberId = editingMemberId;

        if (editingMemberId) {
            const { error } = await db
                .from("members")
                .update(member)
                .eq("member_id", editingMemberId);

            if (error) throw error;
        } else {
            const { data, error } = await db
                .from("members")
                .insert(member)
                .select("member_id")
                .single();

            if (error) throw error;
            memberId = data.member_id;
        }

        // Save wife information
        if (member.marital_status === "Married") {
            const spouse = getSpouseData(memberId);

            const { error } = await db
                .from("spouses")
                .upsert(spouse, { onConflict: "member_id" });

            if (error) {
                throw new Error("Member saved, but wife information failed: " + error.message);
            }
        } else {
            const { error } = await db
                .from("spouses")
                .delete()
                .eq("member_id", memberId);

            if (error) throw error;
        }

        // Replace existing children with updated list
        const { error: deleteChildrenError } = await db
            .from("children")
            .delete()
            .eq("member_id", memberId);

        if (deleteChildrenError) throw deleteChildrenError;

        if (children.length) {
            const rows = children.map(child => ({
                ...child,
                member_id: memberId
            }));

            const { error } = await db
                .from("children")
                .insert(rows);

            if (error) {
                throw new Error("Member saved, but children information failed: " + error.message);
            }
        }

        showMessage(
            editingMemberId
                ? "Member and family information updated successfully!"
                : "Member and family information registered successfully!"
        );

        resetForm();
        await loadMembers();

    } catch (error) {
        showMessage(error.message || "An unexpected error occurred.", "red");
    } finally {
        saveButton.disabled = false;
        saveButton.textContent = editingMemberId ? "UPDATE MEMBER" : "SAVE MEMBER";
    }
});

// Delete member
async function deleteMember(member) {
    if (!confirm("Are you sure you want to delete this member and related family records?")) {
        return;
    }

    try {
        const { data: { user } } = await db.auth.getUser();
        if (!user) throw new Error("Please login first.");

        const { data: profile, error: profileError } = await db
            .from("user_profiles")
            .select("role, is_active")
            .eq("user_id", user.id)
            .single();

        if (profileError || !profile || !profile.is_active ||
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

    document.getElementById("registration_date").value =
        new Date().toISOString().split("T")[0];

    await loadMembers();
}

initializeMembers();
