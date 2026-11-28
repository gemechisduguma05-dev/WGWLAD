
document.addEventListener("DOMContentLoaded", async () => {

    const db = window.db;

    const message = document.getElementById("dashboardMessage");
    const logoutButton = document.getElementById("logoutButton");

    const showMessage = (text) => {
        message.textContent = text;
    };

    // Check Supabase connection
    if (!db) {
        showMessage("Database connection failed. Check config.js.");
        return;
    }

    // Protect dashboard: verify login session
    const { data: authData, error: authError } =
        await db.auth.getUser();

    if (authError || !authData.user) {
        window.location.replace("index.html");
        return;
    }

    const user = authData.user;

    // Load logged-in user's profile
    const { data: profile, error: profileError } = await db
        .from("user_profiles")
        .select("full_name, role, is_active")
        .eq("user_id", user.id)
        .maybeSingle();

    if (profileError || !profile) {
        showMessage("Unable to load your user profile. Contact the administrator.");
        return;
    }

    // Check account status
    if (profile.is_active === false) {
        await db.auth.signOut();
        window.location.replace("index.html");
        return;
    }

    // Display user information
    document.getElementById("userName").textContent =
        profile.full_name || user.email || "User";

    document.getElementById("userRole").textContent =
        "Role: " + (profile.role || "User");

    // Load live database statistics
    async function loadStatistics() {

        const results = await Promise.all([
            db.from("members").select("*", {
                count: "exact",
                head: true
            }),

            db.from("families").select("*", {
                count: "exact",
                head: true
            }),

            db.from("user_profiles").select("*", {
                count: "exact",
                head: true
            })
        ]);

        const elements = [
            "totalMembers",
            "totalFamilies",
            "totalUsers"
        ];

        results.forEach((result, index) => {

            const element = document.getElementById(elements[index]);

            if (result.error) {
                element.textContent = "N/A";
                console.error(
                    "Statistics error:",
                    result.error.message
                );
            } else {
                element.textContent = result.count ?? 0;
            }
        });

        if (results.some(result => result.error)) {
            showMessage(
                "Some statistics could not load. Check database permissions."
            );
        } else {
            showMessage("Dashboard successfully connected to Supabase.");
        }
    }

    await loadStatistics();

    // Logout
    logoutButton.addEventListener("click", async () => {

        logoutButton.disabled = true;
        logoutButton.textContent = "Logging out...";

        const { error } = await db.auth.signOut();

        if (error) {
            showMessage("Logout failed: " + error.message);
            logoutButton.disabled = false;
            logoutButton.textContent = "LOGOUT";
            return;
        }

        window.location.replace("index.html");
    });

});
