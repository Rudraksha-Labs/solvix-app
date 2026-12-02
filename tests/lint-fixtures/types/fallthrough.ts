export function label(kind: number): string {
  let text = "";
  switch (kind) {
    case 1:
      text = "one";
    case 2:
      text += "two";
      break;
  }
  return text;
}
