/** Palavras do nome que têm alguma letra (descarta emoji, "—" e afins). */
function letterWords(name: string): string[] {
  return name
    .trim()
    .split(/\s+/)
    .filter((word) => /\p{L}/u.test(word));
}

function firstLetter(word: string): string {
  return Array.from(word).find((ch) => /\p{L}/u.test(ch)) ?? "";
}

/** Iniciais para avatar: primeira letra das duas primeiras palavras ("Ana Souza" → "AS"). */
export function personInitials(name: string): string {
  const words = letterWords(name);
  if (words.length === 0) return "?";
  return words.slice(0, 2).map(firstLetter).join("").toLocaleUpperCase("pt-BR");
}

/** Primeiro nome para rótulos curtos ("Avaliar Ana"); cai para o nome inteiro. */
export function personFirstName(name: string): string {
  return letterWords(name)[0] ?? name.trim();
}
