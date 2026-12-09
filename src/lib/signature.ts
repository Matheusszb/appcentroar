import { supabase } from "./supabase";

export async function loadSignature(path: string): Promise<string> {
  const { data: blob, error } = await supabase().storage.from("service-photos").download(path);
  if (error || !blob) throw new Error("Não foi possível carregar a assinatura cadastrada.");
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Não foi possível abrir a assinatura."));
    reader.readAsDataURL(blob);
  });
}
