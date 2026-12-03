"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { API_URL, ApiError, api } from "@/lib/api";
import type { Collection, ProductRow, SiteContent } from "@/lib/types";

/** Uploaded photos are stored by the API (/uploads/…); anything else is a full URL. */
export const imgUrl = (src?: string | null) => (!src ? "" : src.startsWith("/") ? `${API_URL}${src}` : src);

/** Sends one photo to the API, which converts it to WebP and returns its path. */
export async function uploadImage(file: File) {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(`${API_URL}/uploads`, { method: "POST", credentials: "include", body });
  const data = (await res.json().catch(() => ({}))) as { src?: string; message?: string };
  if (!res.ok || !data.src) throw new ApiError(res.status, data.message ?? `Upload failed (${res.status})`);
  return data.src;
}

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.satinbysukhmani.com").replace(/\/$/, "");

export const useCollections = () => useQuery({ queryKey: ["collections"], queryFn: () => api.get<Collection[]>("/collections") });
export const useProducts = () => useQuery({ queryKey: ["products"], queryFn: () => api.get<ProductRow[]>("/products") });
export const useSiteContent = () => useQuery({ queryKey: ["site-content"], queryFn: () => api.get<SiteContent>("/site/content") });

/** Refreshes everything a website change can affect, including the "unpublished changes" badge. */
export function useInvalidateSite() {
  const qc = useQueryClient();
  return () => ["products", "product", "collections", "site-content", "publish"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

export function useSaveContent() {
  const invalidate = useInvalidateSite();
  return useMutation({
    mutationFn: (content: SiteContent) => api.put<SiteContent>("/site/content", content),
    onSuccess: () => {
      invalidate();
      toast.success("Saved. Publish to put it on the website.");
    },
  });
}
