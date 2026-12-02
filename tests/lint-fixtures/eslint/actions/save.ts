"use server";

export async function save(input: unknown): Promise<string> {
  return Promise.resolve(String(input));
}
