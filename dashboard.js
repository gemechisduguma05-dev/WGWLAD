

document.addEventListener("DOMContentLoaded", async () => {

    const db = window.db;

    const message = document.getElementById("dashboardMessage");
    const logoutButton = document.getElementById("logoutButton");

    const showMessage = (text) => {
        if (message) message.textContent = text;
    };

    // Check database connection
    if (!db) {
        showMessage("Database connection failed. Check config.js.");
        return;
    }

    // LOGOUT FUNCTION
    logoutButton.addEventListener("click", async () => {

        logoutButton.disabled = true;
        logoutButton.textContent = "Logging out...";

        try {
            const { error } = await db.auth.signOut();

            if (error) throw error;

            window.location.replace("index.html");

        } catch (error) {

            showMessage("Logout failed: " + error.message);

            logoutButton.disabled = false;
            logoutButton.textContent = "LOGOUT";
        }
    });

    try {

        // VERIFY LOGIN SESSION
        const { data: authData, error: authError } =
            await db.auth.getUser();

        if (authError || !authData.user) {
            window.location.replace("index.html");
            return;
        }

        const user = authData.user;

        // LOAD USER PROFILE
        const { data: profile, error: profileError } = await db
            .from("user_profiles")
            .select("full_name, role, is_active")
            .eq("user_id", user.id)
            .maybeSingle();

        if (profileError || !profile) {
            showMessage(
                "Unable to load user profile. Contact administrator."
            );
            return;
        }

        // CHECK ACCOUNT STATUS
        if (profile.is_active === false) {

            await db.auth.signOut();

            window.location.replace("index.html");
            return;
        }

        // DISPLAY USER INFORMATION
        const fullName =
            profile.full_name || user.email || "User";

        document.getElementById("userName").textContent =
            fullName;

        const welcomeName =
            document.getElementById("welcomeName");

        if (welcomeName) {
            welcomeName.textContent = fullName;
        }

        document.getElementById("userRole").textContent =
            "Role: " + (profile.role || "User");

        // LOAD DATABASE STATISTICS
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

            let hasError = false;

            results.forEach((result, index) => {

                const element =
                    document.getElementById(elements[index]);

                if (!element) return;

                if (result.error) {

                    element.textContent = "N/A";
                    hasError = true;

                    console.error(
                        elements[index] + " error:",
                        result.error.message
                    );

                } else {

                    element.textContent =
                        (result.count ?? 0).toLocaleString();
                }

            });

            if (hasError) {

                showMessage(
                    "Some statistics could not load. Check database permissions."
                );

            } else {

                showMessage(
                    "Dashboard successfully connected to Supabase."
                );
            }
        }

        await loadStatistics();

    } catch (error) {

        console.error("Dashboard error:", error);

        showMessage(
            "Dashboard error: " + error.message
        );

    }

});
