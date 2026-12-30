/** Campo ausente ou enviado como arquivo vale como vazio. */
export function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
