import type { Meta } from "@/types/api";
import { request } from "./client";

export const getMeta = () => request<Meta>("/meta", { auth: false });
