import { z } from "zod";

export const uuidSchema = z.string().uuid();

export const kenyanPhoneSchema = z
  .string()
  .regex(/^\+?254[17]\d{8}$/, "Expected Kenyan mobile number (e.g. +2547XXXXXXXX)");

export const moneySchema = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/, "Amount must be a decimal string with up to 2 fraction digits");

export const litresSchema = z
  .string()
  .regex(/^\d+(\.\d{1,3})?$/, "Litres must be a decimal string with up to 3 fraction digits");

export const emailSchema = z.string().email();

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters");

export const organisationNameSchema = z
  .string()
  .trim()
  .min(2, "Organisation name is required")
  .max(200);

export const stationNameSchema = z
  .string()
  .trim()
  .min(2, "Station name is required")
  .max(200);

export const stationCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{2,20}$/, "Use 2–20 letters, numbers, hyphens or underscores");

export const employeeNameSchema = z.string().trim().min(2, "Name is required").max(200);

export const employeeNumberSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,30}$/, "Use a short employee code");

export const customerNameSchema = z.string().trim().min(2, "Customer name is required").max(200);

export const customerNumberSchema = z.union([
  z.literal(""),
  z.string().trim().regex(/^[A-Za-z0-9_-]{1,30}$/, "Use a short customer code"),
]);

export const supplierNameSchema = z.string().trim().min(2, "Supplier name is required").max(200);

export const supplierNumberSchema = z.union([
  z.literal(""),
  z.string().trim().regex(/^[A-Za-z0-9_-]{1,30}$/, "Use a short supplier code"),
]);

export const expenseTitleSchema = z.string().trim().min(2, "Title is required").max(200);

export const fuelPriceSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,4})?$/, "Enter a price with up to 4 decimal places");

export const tankCapacitySchema = litresSchema;

export const machineNozzleCountSchema = z.coerce
  .number()
  .int()
  .refine((n) => n === 1 || n === 2 || n === 4, "Choose 1, 2, or 4 nozzles");

export const meterReadingSchema = litresSchema;

export const mpesaBalanceSchema = moneySchema;