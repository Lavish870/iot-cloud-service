import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const API_URL = (
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

export default async function DashboardLayout({ children }) {
  const cookieStore = await cookies();
  const authToken = cookieStore.get("cura_auth")?.value;

  // No login cookie
  if (!authToken) {
    redirect("/login");
  }

  let response;

  // Verify the JWT with the Express backend
  try {
    response = await fetch(`${API_URL}/api/auth/me`, {
      method: "GET",
      headers: {
        Cookie: `cura_auth=${authToken}`,
      },
      cache: "no-store",
    });
  } catch (error) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "grid",
          placeContent: "center",
          padding: "24px",
          background: "#09090B",
          color: "#FAFAFA",
          textAlign: "center",
        }}
      >
        <h2>Authentication server unavailable</h2>
        <p>
          CURA could not verify your session.
          Please make sure the backend is running.
        </p>
      </main>
    );
  }

  // Invalid or expired JWT
  if (response.status === 401) {
    redirect("/login");
  }

  // Backend error
  if (!response.ok) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "grid",
          placeContent: "center",
          padding: "24px",
          background: "#09090B",
          color: "#FAFAFA",
          textAlign: "center",
        }}
      >
        <h2>Unable to verify your account</h2>
        <p>Please try again when the authentication service is available.</p>
      </main>
    );
  }

  return <>{children}</>;
}