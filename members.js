const db = window.db;

const form = document.getElementById("memberForm");
const message = document.getElementById("memberMessage");
const saveButton = document.getElementById("saveMember");
const tableBody = document.getElementById("membersTableBody");
const searchInput = document.getElementById("memberSearch");
const memberCount = document.getElementById("memberCount");

const registrationView = document.getElementById("registrationView");
const membersFileView = document.getElementById("membersFileView");
const registrationTab = document.getElementById("registrationTab");
const membersFileTab = document.getElementById("membersFileTab");

const familyListView = document.getElementById("familyListView");
const familyDetailsView = document.getElementById("familyDetailsView");
const familyDetailsContent = document.getElementById("familyDetailsContent");
const backToFamilies = document.getElementById("backToFamilies");

const spouseSection = document.getElementById("spouseSection");
const childrenContainer = document.getElementById("childrenContainer");
const addChildButton = document.getElementById("addChild");
const cancelEditButton = document.getElementById("cancelEdit");

let editingMemberId = null;
let editingFamilyId = null;
let allMembers = [];


// ===============================
// HELPER FUNCTIONS
// ===============================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function getValue(id) {
    return document.getElementById(id)?.value?.trim() || null;
}

function setValue(id, value) {
    const element = document.getElementById(id);
    if (element) element.value = value || "";
}

function showMessage(text, type = "success") {
    if (!message) return;

    message.textContent = text;
    message.style.color = type === "error" ? "#dc2626" : "#15803d";
}

function fullName(first, father, grandfather) {
    return [first, father, grandfather]
        .filter(Boolean)
        .join(" ")
        .trim();
}

function showView(view) {
    const registration = view === "registration";

    registrationView.style.display = registration ? "block" : "none";
    membersFileView.style.display = registration ? "none" : "block";

    registrationTab.classList.toggle("active", registration);
    membersFileTab.classList.toggle("active", !registration);
}

function createChildRow(child = {}) {
    const row = document.createElement("div");

    row.className = "child-row";
    row.style.cssText = `
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(140px,1fr));
        gap:10px;
        padding:12px;
        margin-bottom:10px;
        border:1px solid #ddd;
        border-radius:8px;
    `;

    row.innerHTML = `
        <input type="text"
            data-field="full_name"
            placeholder="Full Name"
            value="${escapeHTML(child.full_name || "")}">

        <select data-field="gender">
            <option value="">Gender</option>
            <option value="Male" ${child.gender === "Male" ? "selected" : ""}>Male</option>
            <option value="Female" ${child.gender === "Female" ? "selected" : ""}>Female</option>
        </select>

        <input type="date"
            data-field="birth_date"
            value="${escapeHTML(child.birth_date || "")}">

        <input type="text"
            data-field="education_level"
            placeholder="Education Level"
            value="${escapeHTML(child.education_level || "")}">

        <button type="button" class="remove-child"
            style="background:#dc2626;color:white;border:0;padding:8px;border-radius:6px;">
            Remove
        </button>
    `;

    row.querySelector(".remove-child").addEventListener("click", () => {
        row.remove();
    });

    childrenContainer.appendChild(row);
}

function getChildrenFromForm() {
    return [...childrenContainer.querySelectorAll(".child-row")]
        .map(row => {
            const child = {};

            row.querySelectorAll("[data-field]").forEach(input => {
                child[input.dataset.field] = input.value.trim() || null;
            });

            return child;
        })
        .filter(child => child.full_name);
}


// ===============================
// AUTHORIZATION
// ===============================

async function checkUserAccess() {
    const { data: { user }, error: authError } = await db.auth.getUser();

    if (authError || !user) {
        window.location.href = "index.html";
        return false;
    }

    const { data: profile, error } = await db
        .from("user_profiles")
        .select("role,is_active")
        .eq("user_id", user.id)
        .single();

    if (error || !profile || !profile.is_active) {
        alert("Access denied. Contact the administrator.");
        window.location.href = "index.html";
        return false;
    }

    const allowedRoles = [
        "super_admin",
        "church_admin",
        "secretary"
    ];

    if (!allowedRoles.includes(profile.role)) {
        alert("You do not have permission to manage members.");
        window.location.href = "dashboard.html";
        return false;
    }

    return true;
}


// ===============================
// TAB NAVIGATION
// ===============================

registrationTab.addEventListener("click", () => {
    showView("registration");
});

membersFileTab.addEventListener("click", () => {
    showView("members");
    loadFamilies();
});

backToFamilies.addEventListener("click", () => {
    familyDetailsView.style.display = "none";
    familyListView.style.display = "block";
});


// ===============================
// SPOUSE SECTION
// ===============================

function updateSpouseVisibility() {
    const maritalStatus = getValue("marital_status");

    if (spouseSection) {
        spouseSection.style.display =
            maritalStatus === "Married" ? "block" : "none";
    }
}

document.getElementById("marital_status")
    ?.addEventListener("change", updateSpouseVisibility);


// ===============================
// CHILDREN
// ===============================

addChildButton?.addEventListener("click", () => {
    createChildRow();
});


// ===============================
// FAMILY NAME
// ===============================

function getMainMemberName() {
    return fullName(
        getValue("first_name"),
        getValue("father_name"),
        getValue("grandfather_name")
    );
}


// ===============================
// FORM RESET
// ===============================

function resetForm() {
    form.reset();

    editingMemberId = null;
    editingFamilyId = null;

    childrenContainer.innerHTML = "";

    spouseSection.style.display = "none";

    saveButton.textContent = "Save Member";

    cancelEditButton.style.display = "none";

    showMessage("");

    createChildRow();
}

cancelEditButton?.addEventListener("click", () => {
    resetForm();
});


// ===============================
// LOAD FAMILIES
// ===============================

async function loadFamilies() {
    tableBody.innerHTML = `
        <tr><td colspan="5">Loading families...</td></tr>
    `;

    const { data: members, error } = await db
        .from("members")
        .select("*")
        .order("registration_date", { ascending: false });

    if (error) {
        tableBody.innerHTML = `
            <tr><td colspan="5">Error loading families.</td></tr>
        `;
        console.error(error);
        return;
    }

    const { data: families, error: familyError } = await db
        .from("families")
        .select("*");

    if (familyError) {
        showMessage(familyError.message, "error");
        return;
    }

    allMembers = members || [];

    const familyMap = new Map();

    (families || []).forEach(family => {
        familyMap.set(family.family_id, family);
    });

    const groupedFamilies = new Map();

    allMembers.forEach(member => {
        const familyId = member.family_id;

        if (!groupedFamilies.has(familyId)) {
            groupedFamilies.set(familyId, {
                familyId,
                family: familyMap.get(familyId),
                members: []
            });
        }

        groupedFamilies.get(familyId).members.push(member);
    });

    renderFamilies([...groupedFamilies.values()]);
}


// ===============================
// DISPLAY FAMILY NAMES ONLY
// ===============================

function renderFamilies(families) {
    tableBody.innerHTML = "";

    const search = (searchInput.value || "").toLowerCase();

    const filtered = families.filter(item => {
        const familyName =
            item.family?.family_name ||
            item.members[0]?.first_name ||
            "";

        return familyName.toLowerCase().includes(search);
    });

    memberCount.textContent = filtered.length;

    if (!filtered.length) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5">No families found.</td>
            </tr>
        `;
        return;
    }

    filtered.forEach(item => {
        const familyName =
            item.family?.family_name ||
            fullName(
                item.members[0]?.first_name,
                item.members[0]?.father_name,
                item.members[0]?.grandfather_name
            );

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>
                <button type="button"
                    class="family-name-button"
                    style="border:0;background:none;color:#2563eb;
                    cursor:pointer;font-weight:bold;">
                    ${escapeHTML(familyName)}
                </button>
            </td>
        `;

        row.querySelector("button").addEventListener("click", () => {
            openFamilyDetails(item);
        });

        tableBody.appendChild(row);
    });
}

searchInput?.addEventListener("input", loadFamilies);


// ===============================
// OPEN FAMILY DETAILS
// ===============================

async function openFamilyDetails(familyItem) {
    familyListView.style.display = "none";
    familyDetailsView.style.display = "block";

    familyDetailsContent.innerHTML = "Loading family information...";

    const memberIds = familyItem.members.map(member => member.member_id);

    const { data: spouses, error: spouseError } = await db
        .from("spouses")
        .select("*")
        .in("member_id", memberIds);

    const { data: children, error: childrenError } = await db
        .from("children")
        .select("*")
        .in("member_id", memberIds);

    if (spouseError || childrenError) {
        familyDetailsContent.innerHTML =
            "Could not load all family information.";
        console.error(spouseError || childrenError);
        return;
    }

    let html = `
        <h2>${escapeHTML(
            familyItem.family?.family_name || "Family Details"
        )}</h2>
    `;

    familyItem.members.forEach(member => {
        const memberSpouse = (spouses || []).find(
            spouse => spouse.member_id === member.member_id
        );

        const memberChildren = (children || []).filter(
            child => child.member_id === member.member_id
        );

        html += `
            <div style="border:1px solid #ddd;border-radius:10px;
                padding:15px;margin:15px 0;">

                <h3>Main Member</h3>

                <p><b>Name:</b>
                    ${escapeHTML(fullName(
                        member.first_name,
                        member.father_name,
                        member.grandfather_name
                    ))}
                </p>

                <p><b>Gender:</b> ${escapeHTML(member.gender)}</p>
                <p><b>Birth Date:</b> ${escapeHTML(member.birth_date)}</p>
                <p><b>Phone:</b> ${escapeHTML(member.phone)}</p>
                <p><b>Address:</b> ${escapeHTML(member.address)}</p>
                <p><b>Marital Status:</b> ${escapeHTML(member.marital_status)}</p>
                <p><b>Accepted Christ:</b> ${escapeHTML(member.accepted_christ_date)}</p>
                <p><b>Baptism Date:</b> ${escapeHTML(member.baptism_date)}</p>
                <p><b>Education:</b> ${escapeHTML(member.education_level)}</p>
                <p><b>Occupation:</b> ${escapeHTML(member.occupation)}</p>
                <p><b>Department:</b> ${escapeHTML(member.department)}</p>

                <hr>
        `;

        if (memberSpouse) {
            html += `
                <h3>Spouse Information</h3>
                <p><b>Name:</b> ${escapeHTML(memberSpouse.full_name)}</p>
                <p><b>Birth Date:</b> ${escapeHTML(memberSpouse.birth_date)}</p>
                <p><b>Phone:</b> ${escapeHTML(memberSpouse.phone)}</p>
                <p><b>Address:</b> ${escapeHTML(memberSpouse.address)}</p>
                <p><b>Education:</b> ${escapeHTML(memberSpouse.education_level)}</p>
                <p><b>Occupation:</b> ${escapeHTML(memberSpouse.occupation)}</p>
                <p><b>Accepted Christ:</b> ${escapeHTML(memberSpouse.accepted_christ_date)}</p>
                <p><b>Baptism:</b> ${escapeHTML(memberSpouse.baptism_date)}</p>
                <hr>
            `;
        }

        html += `<h3>Children (${memberChildren.length})</h3>`;

        if (memberChildren.length) {
            memberChildren.forEach(child => {
                html += `
                    <p>
                        <b>Name:</b> ${escapeHTML(child.full_name)}
                        | <b>Gender:</b> ${escapeHTML(child.gender)}
                        | <b>Birth:</b> ${escapeHTML(child.birth_date)}
                        | <b>Education:</b> ${escapeHTML(child.education_level)}
                    </p>
                `;
            });
        } else {
            html += "<p>No children registered.</p>";
        }

        html += `
                <hr>
                <button type="button" class="edit-member"
                    data-id="${escapeHTML(member.member_id)}">
                    Edit
                </button>

                <button type="button" class="delete-member"
                    data-id="${escapeHTML(member.member_id)}"
                    style="background:#dc2626;color:white;">
                    Delete
                </button>

            </div>
        `;
    });

    familyDetailsContent.innerHTML = html;

    familyDetailsContent.querySelectorAll(".edit-member")
        .forEach(button => {
            button.addEventListener("click", () => {
                editMember(button.dataset.id);
            });
        });

    familyDetailsContent.querySelectorAll(".delete-member")
        .forEach(button => {
            button.addEventListener("click", () => {
                deleteMember(button.dataset.id);
            });
        });
}
