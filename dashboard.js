
document.addEventListener("DOMContentLoaded", async () => {

    const db = window.db;

    const message = document.getElementById("dashboardMessage");
    const logoutButton = document.getElementById("logoutButton");
    const activitiesContainer =
        document.getElementById("recentActivities");

    const showMessage = (text) => {
        if (message) message.textContent = text;
    };

    if (!db) {
        showMessage("Database connection failed. Check config.js.");
        return;
    }

    // LOGOUT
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

    try {

        // CHECK LOGIN
        const { data: authData, error: authError } =
            await db.auth.getUser();

        if (authError || !authData.user) {
            window.location.replace("index.html");
            return;
        }

        const user = authData.user;

        // LOAD PROFILE
        const { data: profile, error: profileError } =
            await db
                .from("user_profiles")
                .select("full_name, role, is_active")
                .eq("user_id", user.id)
                .maybeSingle();

        if (profileError || !profile) {
            showMessage("Unable to load user profile.");
            return;
        }

        if (profile.is_active === false) {
            await db.auth.signOut();
            window.location.replace("index.html");
            return;
        }

        // DISPLAY PROFILE
        const fullName =
            profile.full_name || user.email || "User";

        document.getElementById("userName").textContent =
            fullName;

        document.getElementById("welcomeName").textContent =
            fullName;

        document.getElementById("userRole").textContent =
            "Role: " + (profile.role || "User");

        // LOAD STATISTICS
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
                        elements[index],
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
            }
        }

        // LOAD RECENT ACTIVITIES
        async function loadRecentActivities() {

            activitiesContainer.innerHTML =
                '<p class="empty-activities">Loading activities...</p>';

            const { data, error } = await db
                .from("activity_logs")
                .select("user_name, action, module, description, created_at")
                .order("created_at", { ascending: false })
                .limit(10);

            if (error) {

                console.error("Activities error:", error.message);

                activitiesContainer.textContent =
                    "Unable to load recent activities. Check permissions.";

                return;
            }

            if (!data || data.length === 0) {

                activitiesContainer.innerHTML =
                    '<p class="empty-activities">No activities recorded yet.</p>';

                return;
            }

            const icons = {
                members: "👥",
                families: "🏠",
                finance: "💰",
                users: "👤",
                settings: "⚙️"
            };

            activitiesContainer.replaceChildren();

            data.forEach(activity => {

                const item = document.createElement("div");
                item.className = "activity-item";

                const icon = document.createElement("div");
                icon.className = "activity-icon";
                icon.textContent =
                    icons[(activity.module || "").toLowerCase()] || "📌";

                const details = document.createElement("div");
                details.className = "activity-details";

                const heading = document.createElement("h4");
                heading.textContent =
                    activity.action || "Activity";

                const description = document.createElement("p");
                description.textContent =
                    (activity.description || activity.module || "") +
                    " · " +
                    (activity.user_name || "User");

                const time = document.createElement("div");
                time.className = "activity-time";

                const date = new Date(activity.created_at);

                time.textContent =
                    isNaN(date.getTime())
                    ? ""
                    : date.toLocaleString();

                details.append(heading, description, time);
                item.append(icon, details);

                activitiesContainer.appendChild(item);
            });
        }

        await Promise.all([
            loadStatistics(),
            loadRecentActivities()
        ]);

        showMessage(
            "Dashboard successfully connected to Supabase."
        );

    } catch (error) {

        console.error("Dashboard error:", error);

        showMessage("Dashboard error: " + error.message);
    }

});
