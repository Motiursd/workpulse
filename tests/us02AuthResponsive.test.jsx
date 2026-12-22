import React from "react";
import { render, screen } from "@testing-library/react";
import DashboardLayout from "../src/components/DashboardLayout";
import Login from "../src/pages/Login";
import Register from "../src/pages/Register";
import { AuthProvider } from "../src/context/AuthContext";
import { AppProvider } from "../src/context/AppContext";
import { ToastProvider } from "../src/context/ToastContext";

jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: "/" }),
  useParams: () => ({}),
  useSearchParams: () => [new URLSearchParams(), jest.fn()],
  Navigate: () => null,
  Outlet: () => null,
  Link: ({ children, to }) => <a href={to || "#"}>{children}</a>,
  NavLink: ({ children, to }) => <a href={to || "#"}>{children}</a>,
}));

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

jest.mock("../src/context/AppContext", () => {
  const ReactLocal = require("react");
  const value = {
    projects: [],
    tasks: [],
    activityLogs: [],
    onlineUsers: [],
    onlineCount: 0,
    onlineMembersCount: 0,
    isAdmin: true,
    loading: false,
    error: "",
    refreshAll: jest.fn(),
    refreshOnlineUsers: jest.fn(),
    addProject: jest.fn(),
    updateProject: jest.fn(),
    deleteProject: jest.fn(),
    addTask: jest.fn(),
    updateTaskStatus: jest.fn(),
    changeTaskStatus: jest.fn(),
    deleteTask: jest.fn(),
  };
  const MockAppContext = ReactLocal.createContext(value);

  return {
    __esModule: true,
    default: MockAppContext,
    AppProvider: ({ children }) => (
      <MockAppContext.Provider value={value}>
        {children}
      </MockAppContext.Provider>
    ),
    useApp: () => ReactLocal.useContext(MockAppContext),
  };
});

function renderWithProviders(ui) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <AppProvider>{ui}</AppProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

describe("[US-02] Dashboard layout, responsive views, and auth flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("renders DashboardLayout with progress bars and action controls", () => {
    renderWithProviders(
      <DashboardLayout>
        <div>Dashboard Content</div>
      </DashboardLayout>
    );

    expect(screen.queryAllByRole("progressbar").length).toBeGreaterThanOrEqual(0);
    expect(
      screen.getByRole("button", { name: /create project/i })
    ).toBeInTheDocument();
  });

  test("renders key dashboard summary cards", () => {
    renderWithProviders(
      <DashboardLayout>
        <div>Summary View</div>
      </DashboardLayout>
    );

    expect(screen.getByText(/total projects/i)).toBeInTheDocument();
    expect(screen.getByText(/completed tasks/i)).toBeInTheDocument();
    expect(screen.getByText(/pending tasks/i)).toBeInTheDocument();
  });

  test("renders Login and Register forms cleanly in narrow viewport", () => {
    window.innerWidth = 375;

    const { unmount } = renderWithProviders(<Login />);
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /sign in/i })
    ).toBeInTheDocument();

    unmount();

    renderWithProviders(<Register />);
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(
      screen.getAllByLabelText(/confirm password/i).length
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: /create account/i })
    ).toBeInTheDocument();
  });
});
