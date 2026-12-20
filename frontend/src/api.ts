export const API_URL = import.meta.env?.VITE_API_URL ?? "http://localhost:3001";

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("npoc-token");
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!response.ok) {
    if (response.status === 401 && path.startsWith("/api/admin/")) {
      localStorage.removeItem("npoc-token");
      window.location.assign("/login");
    }
    const body = await response.json().catch(() => ({ error: "Erro na requisição." }));
    throw new Error(body.error ?? "Erro na requisição.");
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
