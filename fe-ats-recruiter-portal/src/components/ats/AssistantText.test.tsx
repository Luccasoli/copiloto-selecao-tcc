import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AssistantText } from "./AssistantText";

describe("AssistantText", () => {
  it("renders bold, headings and lists instead of raw markdown marks", () => {
    const { container } = render(
      <AssistantText
        text={
          "### Distribuição\n* **Triagem:** 2 inscritos\n* Entrevista: 0\n\nA pessoa *não* tem WCAG."
        }
      />,
    );

    expect(container.textContent).not.toContain("**");
    expect(container.textContent).not.toContain("###");
    expect(screen.getByText("Distribuição")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Triagem:").tagName).toBe("STRONG");
    expect(screen.getByText("não").tagName).toBe("EM");
  });

  it("keeps any HTML in the text as plain text", () => {
    const { container } = render(<AssistantText text={"<img src=x onerror=alert(1)> oi"} />);

    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("<img src=x onerror=alert(1)> oi");
  });
});
