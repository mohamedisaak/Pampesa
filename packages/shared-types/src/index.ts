/** Branded ID types for compile-time tenant safety (runtime validation in Zod). */
export type OrganisationId = string & { readonly __brand: "OrganisationId" };
export type StationId = string & { readonly __brand: "StationId" };
export type EmployeeId = string & { readonly __brand: "EmployeeId" };
export type ShiftId = string & { readonly __brand: "ShiftId" };

export const PAMPESA_APP_NAME = "Pampesa" as const;

export type AppEnvironment = "development" | "staging" | "production";