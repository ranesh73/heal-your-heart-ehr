export { formatCurrencyINR, formatClinicalDate } from "./formatters";
export type Row = Record<string, any>;
export type Field = {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: string[] | null;
  min?: number | null;
  max?: number | null;
};
export let branch = "";
let csrf = "";
export function setSession(nextCsrf: string, nextBranch?: string) {
  csrf = nextCsrf;
  if (nextBranch !== undefined) branch = nextBranch;
}
export async function api<T = any>(
  path: string,
  method = "GET",
  body?: any,
): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const cleanPath = path.startsWith("/api")
    ? path
    : "/api" + (path.startsWith("/") ? path : "/" + path);
  const payload: BodyInit | null | undefined =
    body === undefined
      ? undefined
      : isForm
        ? body
        : JSON.stringify(body);

  try {
    const storedToken =
      (typeof localStorage !== "undefined" &&
        (localStorage.getItem("token") ||
          localStorage.getItem("auth_token") ||
          localStorage.getItem("ehr_token"))) ||
      (typeof sessionStorage !== "undefined" &&
        (sessionStorage.getItem("token") || sessionStorage.getItem("auth_token")));

    const response = await fetch(cleanPath, {
      method,
      credentials: "same-origin",
      headers: {
        ...(isForm ? {} : { "Content-Type": "application/json" }),
        "X-CSRF-Token": csrf,
        "X-Facility-ID": branch,
        ...(storedToken ? { Authorization: `Bearer ${storedToken}` } : {}),
      },
      body: payload,
    });
    if (!response.ok) {
      if (response.status === 401) {
        csrf = "";
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("token");
          localStorage.removeItem("auth_token");
          localStorage.removeItem("ehr_token");
        }
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.removeItem("token");
          sessionStorage.removeItem("auth_token");
        }
        if (
          typeof window !== "undefined" &&
          !window.location.hash.startsWith("#/login") &&
          window.location.hash !== "" &&
          window.location.hash !== "#/"
        ) {
          window.location.hash = "#/login";
        }
        const err: any = new Error("Session expired. Please sign in again.");
        err.status = 401;
        throw err;
      }
      if (response.status === 403) {
        const err: any = new Error("Access restricted. You do not have permission for this clinical action.");
        err.status = 403;
        throw err;
      }
      const data = await response
        .json()
        .catch(() => ({ detail: `Request failed with status ${response.status}` }));
      const errorObj: any = new Error(
        typeof data.detail === "string"
          ? data.detail
          : "Please check the supplied values",
      );
      errorObj.status = response.status;
      errorObj.response = { data, status: response.status };
      throw errorObj;
    }
    return response.json();
  } catch (err: any) {
    if (err.name === "TypeError" && (err.message || "").toLowerCase().includes("fetch")) {
      throw new Error("Unable to connect to the EHR server. Please check your network and verify the backend is active.");
    }
    throw err;
  }
}
export async function download(path: string, filename: string) {
  const cleanPath = path.startsWith("/api") ? path : "/api" + path;
  const r = await fetch(cleanPath, {
    headers: { "X-Facility-ID": branch },
    credentials: "same-origin",
  });
  if (!r.ok) {
    const data = await r.json().catch(() => null);
    throw new Error(typeof data?.detail === "string" ? data.detail : "Unable to download this file");
  }
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function fetchPdfBlobUrl(path: string): Promise<string> {
  const cleanPath = path.startsWith("/api") ? path : "/api" + path;
  const r = await fetch(cleanPath, {
    headers: { "X-Facility-ID": branch },
    credentials: "same-origin",
  });
  if (!r.ok) {
    const data = await r.json().catch(() => null);
    throw new Error(typeof data?.detail === "string" ? data.detail : `Request failed with status ${r.status}`);
  }
  const blob = await r.blob();
  return URL.createObjectURL(blob);
}
export const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format((paise || 0) / 100);
export const dateTime = (value: string) => {
  if (!value) return "—";
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return String(value);
  }
};

export const day = (value: string) => {
  if (!value) return "—";
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(d);
  } catch {
    return String(value);
  }
};
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const localInput = (value: string) =>
  new Date(new Date(value).getTime() + 330 * 60000).toISOString().slice(0, 16);
export const toISO = (value: string) => {
  if (!value) return value;
  if (value.includes("+") || value.endsWith("Z")) return value;
  if (value.length === 16) return value + ":00+05:30";
  if (value.length === 19) return value + "+05:30";
  return value + "+05:30";
};
export const label = (value: string) =>
  value?.replaceAll("_", " ").replaceAll("-", " ") || "—";
export function navigate(path: string) {
  const target = path.startsWith("#") ? path.slice(1) : path;
  location.hash = target;
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
export const patientName = (id: string, patients: Row[]) =>
  patients.find((p) => p.id === id)?.name || "Patient";
