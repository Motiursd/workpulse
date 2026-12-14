import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Login from "../src/pages/Login";
import Register from "../src/pages/Register";
import { AuthProvider } from "../src/context/AuthContext";
import { ToastProvider } from "../src/context/ToastContext";
import { authService } from "../src/services/authService";

jest.mock(
  "react-router-dom",
  () => ({
    Link: ({ to, children, ...props }) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
    useNavigate: () => jest.fn(),
    useLocation: () => ({ state: null }),
  }),
  { virtual: true }
);

jest.mock("../src/services/authService", () => ({
  authService: {
    getCurrentUser: jest.fn(() => null),
    login: jest.fn(),
    requestSignInCode: jest.fn(),
verifySignInCode: jest.fn(),
    register: jest.fn(),
    logout: jest.fn(),
  },
}));

function renderWithProviders(ui) {
  return render(
    <ToastProvider>
      <AuthProvider>{ui}</AuthProvider>
    </ToastProvider>
  );
}

describe("Login & Register form validation ([FE-06])", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    authService.getCurrentUser.mockReturnValue(null);
  });

  test("shows validation errors on Login when submitting empty or invalid fields", async () => {
    renderWithProviders(<Login />);

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText(/email address is required/i)
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/password is required/i)
    ).toBeInTheDocument();

    const emailInput = screen.getByLabelText(/email address/i);
    fireEvent.change(emailInput, { target: { value: "invalid-email" } });
    fireEvent.blur(emailInput);

    expect(
      await screen.findByText(/please enter a valid email address/i)
    ).toBeInTheDocument();
  });

  test("toggles password visibility, requests a code and shows a verification error", async () => {
  authService.requestSignInCode.mockResolvedValue({
    message: "Code sent"
  });

  authService.verifySignInCode.mockResolvedValue({
    ok: false,
    error: "Invalid test code"
  });

  renderWithProviders(<Login />);

  const passwordInput = screen.getByLabelText(/^password$/i);

  expect(passwordInput).toHaveAttribute("type", "password");

  fireEvent.click(
    screen.getByRole("button", { name: /show password/i })
  );

  expect(passwordInput).toHaveAttribute("type", "text");

  fireEvent.change(
    screen.getByLabelText(/email address/i),
    {
      target: { value: "motiur@workpulse.dev" },
    }
  );

  fireEvent.change(passwordInput, {
    target: { value: "secret123" }
  });

  fireEvent.click(
    screen.getByRole("button", { name: /sign in/i })
  );

  const input = await screen.findByLabelText(
    /6-digit verification code/i
  );

  expect(authService.requestSignInCode).toHaveBeenCalledWith({
    email: "motiur@workpulse.dev",
    password: "secret123",
  });

  expect(authService.verifySignInCode).not.toHaveBeenCalled();

  fireEvent.change(input, {
    target: { value: "123456" }
  });

  fireEvent.click(
    screen.getByRole("button", { name: /verify code/i })
  );

  expect(
    await screen.findByText("Invalid test code")
  ).toBeInTheDocument();

  expect(authService.verifySignInCode).toHaveBeenCalledWith(
    expect.objectContaining({
      code: "123456",
      email: "motiur@workpulse.dev"
    })
  );
});

   

  test("validates password mismatch and submits valid Register form", async () => {
    authService.register.mockResolvedValue({
      user: {
        name: "Motiur Rahman",
        email: "motiur@workpulse.dev",
        role: "Frontend Developer",
      },
    });

    renderWithProviders(<Register />);

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "Motiur Rahman" },
    });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "motiur@workpulse.dev" },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "StrongPass1" },
    });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), {
      target: { value: "DifferentPass1" },
    });

    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      await screen.findByText(/passwords do not match/i)
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^confirm password$/i), {
      target: { value: "StrongPass1" },
    });

    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(authService.register).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "motiur@workpulse.dev",
          role: "Frontend Developer",
          password: "StrongPass1",
        })
      );
    });
  });
});