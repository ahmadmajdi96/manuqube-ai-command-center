import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithPassword = vi.fn();
const navigate = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithPassword: (...args: unknown[]) => signInWithPassword(...args), resetPasswordForEmail: vi.fn() } },
}));
vi.mock("@/integrations/lovable/index", () => ({ lovable: { auth: { signInWithOAuth: vi.fn() } } }));
vi.mock("@lovable.dev/cloud-auth-js/react", () => ({ LovableMark: () => null }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/assets/mq-logo.png.asset.json", () => ({ default: { url: "/logo.png" } }));

import { SignInPanel } from "@/components/mq/sign-in-panel";

describe("Only people the owner invites can sign in", () => {
  beforeEach(() => {
    signInWithPassword.mockReset();
    navigate.mockReset();
  });

  it("A visitor finds no way to create an account on the entrance", () => {
    render(<SignInPanel />);
    expect(screen.queryByRole("button", { name: /sign up|create (an )?account|register|guest/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /sign up|create (an )?account|register/i })).toBeNull();
    expect(screen.getByText(/access is by invitation/i)).toBeInTheDocument();
  });

  it("A person who was not invited is refused and stays on the entrance", async () => {
    signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    render(<SignInPanel />);
    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "stranger@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "some-password" } });
    fireEvent.click(screen.getByRole("button", { name: /enter workspace/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("don't match an invited account");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("An invited person who signs in is taken to the workspace", async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    render(<SignInPanel />);
    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "planner@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-password" } });
    fireEvent.click(screen.getByRole("button", { name: /enter workspace/i }));
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/app", search: {} }));
  });
});
