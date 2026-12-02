export function grade(score: number, bonus: boolean, late: boolean): string {
  if (score > 90 && bonus) return "a+";
  if (score > 90) return "a";
  if (score > 80 || bonus) return "b";
  if (score > 70) return "c";
  if (score > 60 && !late) return "d";
  if (score > 50) return "e";
  if (late) return "late";
  return score > 40 ? "f" : bonus ? "g" : "h";
}
