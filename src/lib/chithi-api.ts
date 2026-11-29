import { DEFAULT_PAGE_SIZE, type Paginated } from "./pagination.ts";

export type PaperStyle = "classic" | "modern" | "minimal";

export type Chithi = {
  id: string;
  content: string;
  source: "manual" | "ai";
  generated_for: number | null;
  paper_style: PaperStyle;
  created_at: number;
  updated_at: number;
};

export type CreateChithiOptions = {
  paperStyle?: PaperStyle;
  generatedFor?: number | null;
};

export type ChithiPatch = string | { content?: string; paperStyle?: PaperStyle; generatedFor?: number | null };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`${response.status} ${detail}`.trim());
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function listChithis(
  page = 1,
  limit = DEFAULT_PAGE_SIZE,
): Promise<Paginated<Chithi>> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  return request<Paginated<Chithi>>(`/api/chithis?${params.toString()}`);
}

export function createChithi(content: string, options: CreateChithiOptions = {}): Promise<Chithi> {
  return request<Chithi>("/api/chithis", {
    method: "POST",
    body: JSON.stringify({
      content,
      ...(options.paperStyle ? { paper_style: options.paperStyle } : {}),
      ...(options.generatedFor != null ? { generated_for: options.generatedFor } : {}),
    }),
  });
}

export function getChithi(id: string): Promise<Chithi> {
  return request<Chithi>(`/api/chithis/${encodeURIComponent(id)}`);
}

export function updateChithi(id: string, patch: ChithiPatch): Promise<Chithi> {
  const body = typeof patch === "string"
    ? { content: patch }
    : {
        ...(patch.content !== undefined ? { content: patch.content } : {}),
        ...(patch.paperStyle !== undefined ? { paper_style: patch.paperStyle } : {}),
        ...("generatedFor" in patch ? { generated_for: patch.generatedFor ?? null } : {}),
      };
  return request<Chithi>(`/api/chithis/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export async function deleteChithi(id: string): Promise<void> {
  await request<void>(`/api/chithis/${encodeURIComponent(id)}`, { method: "DELETE" });
}
