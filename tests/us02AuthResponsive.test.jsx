import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import DashboardLayout from "../src/components/DashboardLayout";
import Login from "../src/pages/Login";
import Register from "../src/pages/Register";
import { AuthProvider } from "../src/context/AuthContext";
import { ToastProvider } from "../src/context/ToastContext";

const mockNavigate = jest.fn();

jest.mock(
  "react-router-dom",
  () => ({
    Link: ({ to, children, ...props }) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
    useNavigate: () => mockNavigate,
    useLocation: () => ({ state: null }),
  }),
  { virtual: true }
);

jest.mock("../src/services/authService", () => ({
  authService: {
    getCurrentUser: jest.fn(() => ({
      id: "user-1",
      name: "Motiur Rahman",
      email: "motiur@workpulse.dev",
      role: "admin",
    })),
    login: jest.fn(),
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

describe("[US-02] Dashboard layout, responsive views, and auth flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("renders DashboardLayout overview, progress bars, and navigates on Create Project", () => {
    renderWithProviders(<DashboardLayout />);

    expect(
      screen.getByRole("heading", { name: /dashboard/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/welcome back, motiur/i)).toBeInTheDocument();
    expect(screen.getByText("Website Development")).toBeInTheDocument();

    const progressBars = screen.getAllByRole("progressbar");
    expect(progressBars.length).toBe(3);

    fireEvent.click(
      screen.getByRole("button", { name: /\+ create project/i })
    );
    expect(mockNavigate).toHaveBeenCalledWith("/projects");
  });

  test("computes dynamic stats from provided projectsData and tasksData", () => {
    const projectsData = [
      {
        id: 10,
        name: "WorkPulse Core",
        category: "Web",
        progress: 100,
        status: "Completed",
      },
      {
        id: 11,
        name: "Mobile UI",
        category: "Design",
        progress: 50,
        status: "In Progress",
      },
    ];
    const tasksData = [
      { id: 1, title: "Auth API", status: "Completed" },
      { id: 2, title: "Responsive CSS", completed: true },
      { id: 3, title: "E2E Tests", status: "Pending" },
    ];

    renderWithProviders(
      <DashboardLayout projectsData={projectsData} tasksData={tasksData} />
    );

    expect(screen.getByText("WorkPulse Core")).toBeInTheDocument();
    expect(screen.getByText("Total Projects")).toBeInTheDocument();
    expect(screen.getByText("Completed Tasks")).toBeInTheDocument();
    expect(screen.getByText("Pending Tasks")).toBeInTheDocument();
  });

  test("renders Login and Register forms cleanly in narrow viewport", () => {
    window.innerWidth = 375;
    fireEvent(window, new Event("resize"));

    const { unmount } = renderWithProviders(<Login />);
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    unmount();

    renderWithProviders(<Register />);
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /create account/i })
    ).toBeInTheDocument();
  });
});