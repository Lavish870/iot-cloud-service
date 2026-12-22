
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

  if (!authToken) {
    redirect("/login");
  }

  let response;

  try {
    response = await fetch(`${API_URL}/api/auth/me`, {
      method: "GET",
      headers: {
        Cookie: `cura_auth=${authToken}`,
      },
      cache: "no-store",
    });
  } catch {
    return (
      <main className="min-h-screen grid place-items-center bg-[#09090B] px-6 text-center text-white">
        <div className="max-w-md rounded-2xl border border-white/10 bg-[#17171B] p-8">
          <h1 className="mb-3 text-xl font-bold">
            Authentication server unavailable
          </h1>

          <p className="mb-6 text-sm text-zinc-400">
            CURA could not verify your session. Please check your backend
            connection and try again.
          </p>

          <a
            href="/dashboard"
            className="inline-flex rounded-xl bg-[#FF4F00] px-5 py-3 text-sm font-semibold text-white"
          >
            Try again
          </a>
        </div>
      </main>
    );
  }

  if (response.status === 401) {
    redirect("/login");
  }

  if (!response.ok) {
    return (
      <main className="min-h-screen grid place-items-center bg-[#09090B] px-6 text-center text-white">
        <div className="max-w-md rounded-2xl border border-white/10 bg-[#17171B] p-8">
          <h1 className="mb-3 text-xl font-bold">
            Unable to verify your session
          </h1>

          <p className="text-sm text-zinc-400">
            Something went wrong while verifying your authentication.
            Please try again.
          </p>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
