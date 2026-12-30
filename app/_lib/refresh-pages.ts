import { revalidatePath } from "next/cache";

/**
 * Renova a página atual e descarta as que o navegador guardou, como a vitrine e
 * a lista de eventos. Só pode ser chamada em server actions.
 */
export function refreshPages(): void {
  revalidatePath("/", "layout");
}
