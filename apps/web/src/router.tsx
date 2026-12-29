import { createBrowserRouter, Link } from "react-router-dom";
import { Shell } from "./app/Shell";
import { AuthPage } from "./features/auth/AuthPage";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { NotesPage } from "./features/notes/NotesPage";
import { TasksPage } from "./features/tasks/TasksPage";
import { AssistantPage } from "./features/assistant/AssistantPage";
/** Declares public and protected workspace routes. */
export function createRouter() {
  return createBrowserRouter([
    { path: "/login", element: <AuthPage /> },
    { path: "/register", element: <AuthPage register /> },
    {
      path: "/",
      element: <Shell />,
      children: [
        { index: true, element: <DashboardPage /> },
        { path: "notes", element: <NotesPage /> },
        { path: "notes/:id", element: <NotesPage /> },
        { path: "tasks", element: <TasksPage /> },
        { path: "assistant", element: <AssistantPage /> },
        {
          path: "*",
          element: (
            <>
              <h1>Page not found</h1>
              <Link to="/">Return to overview</Link>
            </>
          ),
        },
      ],
    },
  ]);
}
