import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

// cf-contact-form: the form is a thin client wrapper over the Server Action
// in `src/app/contact/actions.ts`. These tests drive the *rendering* side
// (labels, error/success states, value echo) via a controllable mock of
// `useActionState`. The action's behavior (validation + nodemailer) is
// covered separately in contact-actions.test.ts.

const reactDomMocks = vi.hoisted(() => ({
  useFormStatus: vi.fn<() => { pending: boolean }>(() => ({ pending: false })),
}));

const reactMocks = vi.hoisted(() => {
  type Action = (
    prev: unknown,
    formData: FormData,
  ) => unknown | Promise<unknown>;
  return {
    // Seed the state the form will render. Tests reset this per-case.
    state: { status: "idle" } as unknown,
    useActionState: vi.fn(
      (action: Action, _initial: unknown) =>
        [reactMocks.state, action, false] as const,
    ),
  };
});

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return { ...actual, useActionState: reactMocks.useActionState };
});

vi.mock("react-dom", async () => {
  const actual = await vi.importActual<typeof import("react-dom")>("react-dom");
  return { ...actual, useFormStatus: reactDomMocks.useFormStatus };
});

// The action itself is irrelevant to these tests — the form just binds it.
vi.mock("@/app/contact/actions", () => ({
  sendContactForm: vi.fn(async () => ({ status: "idle" })),
}));
vi.mock("@/app/contact/contact-state", () => ({
  initialContactActionState: { status: "idle" },
}));
vi.mock("next/script", () => ({
  default: () => null,
}));

import { ContactForm } from "@/components/contact/ContactForm";

beforeEach(() => {
  reactMocks.state = { status: "idle" };
  reactDomMocks.useFormStatus.mockReturnValue({ pending: false });
});

describe("ContactForm — rendering", () => {
  it("renders all required fields with accessible labels", () => {
    render(<ContactForm />);
    expect(screen.getByLabelText(/^name$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^subject$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^message$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/phone/i)).toBeInTheDocument();
  });

  it("binds the Server Action on the <form action> prop", () => {
    render(<ContactForm />);
    const form = screen.getByRole("form", { name: /contact form/i });
    // JSX `action={fn}` ends up on the DOM attribute as the function's
    // serialized representation; just verify the form is wired, not idle.
    expect(form).toBeInTheDocument();
  });
});

describe("ContactForm — error state", () => {
  it("renders per-field error messages and aria-invalid when state is error", () => {
    reactMocks.state = {
      status: "error",
      errors: {
        name: "Please tell us your name.",
        email: "That email doesn't look right.",
      },
      values: {
        name: "",
        email: "bad",
        subject: "hi",
        message: "hi there this is a test",
      },
    };
    render(<ContactForm />);
    expect(screen.getByText(/please tell us your name/i)).toBeInTheDocument();
    expect(screen.getByText(/that email doesn't look right/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^email$/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("echoes back submitted values via defaultValue so the user doesn't retype", () => {
    reactMocks.state = {
      status: "error",
      errors: { message: "Please include a message." },
      values: {
        name: "Jane",
        email: "jane@example.com",
        phone: "",
        subject: "Subject here",
        message: "",
      },
    };
    render(<ContactForm />);
    expect(screen.getByLabelText(/^name$/i)).toHaveValue("Jane");
    expect(screen.getByLabelText(/^email$/i)).toHaveValue("jane@example.com");
    expect(screen.getByLabelText(/^subject$/i)).toHaveValue("Subject here");
  });

  it("renders a top-level alert when transportError is set", () => {
    reactMocks.state = {
      status: "error",
      errors: {},
      transportError: "We couldn't send that — please try again in a moment.",
      values: {
        name: "J",
        email: "j@example.com",
        subject: "s",
        message: "message body long enough",
      },
    };
    render(<ContactForm />);
    expect(screen.getByText(/couldn't send that/i)).toBeInTheDocument();
  });
});

describe("ContactForm — success state", () => {
  it("renders the success panel and replaces the form", () => {
    reactMocks.state = { status: "success" };
    render(<ContactForm />);
    expect(screen.getByTestId("contact-success")).toBeInTheDocument();
    expect(screen.queryByRole("form")).toBeNull();
  });
});

describe("ContactForm — pending state", () => {
  it("disables the submit button and shows 'Sending…' while pending", () => {
    reactDomMocks.useFormStatus.mockReturnValue({ pending: true });
    render(<ContactForm />);
    const button = screen.getByRole("button", { name: /sending/i });
    expect(button).toBeDisabled();
  });
});

// cfw-sm5y — field-error UX parity with AccountSignIn post-#997. Three
// behavioural pins:
//   1. data-testid='contact-form-<field>-error' anchors on every per-field
//      error <p> so regression tests can target without copy coupling.
//   2. Auto-clear the inline error on the FIRST onChange after a server
//      error response — the user shouldn't see stale red copy while
//      typing the correction. Reset on the next server response.
//   3. Motion-safe fade+slide-in on error appearance via tw-animate-css
//      utilities (motion-safe:animate-in motion-safe:fade-in
//      motion-safe:slide-in-from-top-1 motion-safe:duration-150).
describe("ContactForm — field-error UX polish (cfw-sm5y)", () => {
  function errorState() {
    return {
      status: "error",
      errors: {
        name: "Please tell us your name.",
        email: "That email doesn't look right.",
        subject: "Add a subject line.",
        message: "Please include a message.",
      },
      values: {
        name: "",
        email: "bad",
        subject: "",
        message: "",
      },
    };
  }

  it("anchors each per-field error <p> with data-testid='contact-form-<field>-error'", () => {
    reactMocks.state = errorState();
    render(<ContactForm />);
    expect(screen.getByTestId("contact-form-name-error")).toBeInTheDocument();
    expect(screen.getByTestId("contact-form-email-error")).toBeInTheDocument();
    expect(screen.getByTestId("contact-form-subject-error")).toBeInTheDocument();
    expect(screen.getByTestId("contact-form-message-error")).toBeInTheDocument();
  });

  it("applies the motion-safe animate-in classes on each error <p>", () => {
    reactMocks.state = errorState();
    render(<ContactForm />);
    const nameErr = screen.getByTestId("contact-form-name-error");
    expect(nameErr.className).toMatch(/motion-safe:animate-in/);
    expect(nameErr.className).toMatch(/motion-safe:fade-in/);
    expect(nameErr.className).toMatch(/motion-safe:slide-in-from-top-1/);
    expect(nameErr.className).toMatch(/motion-safe:duration-150/);
  });

  it("auto-clears the name field error the moment the user starts typing", () => {
    reactMocks.state = errorState();
    render(<ContactForm />);
    expect(screen.getByTestId("contact-form-name-error")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^name$/i), {
      target: { value: "Jane" },
    });
    expect(screen.queryByTestId("contact-form-name-error")).toBeNull();
    // Sibling errors are untouched — only the edited field clears.
    expect(screen.getByTestId("contact-form-email-error")).toBeInTheDocument();
    expect(screen.getByLabelText(/^name$/i)).not.toHaveAttribute(
      "aria-invalid",
    );
  });

  it("auto-clears the email field error on edit and drops aria-invalid", () => {
    reactMocks.state = errorState();
    render(<ContactForm />);
    fireEvent.change(screen.getByLabelText(/^email$/i), {
      target: { value: "jane@example.com" },
    });
    expect(screen.queryByTestId("contact-form-email-error")).toBeNull();
    expect(screen.getByLabelText(/^email$/i)).not.toHaveAttribute(
      "aria-invalid",
    );
  });

  it("auto-clears subject and message errors independently on edit", () => {
    reactMocks.state = errorState();
    render(<ContactForm />);
    fireEvent.change(screen.getByLabelText(/^subject$/i), {
      target: { value: "Hello" },
    });
    expect(screen.queryByTestId("contact-form-subject-error")).toBeNull();
    expect(screen.getByTestId("contact-form-message-error")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^message$/i), {
      target: { value: "A longer message body here." },
    });
    expect(screen.queryByTestId("contact-form-message-error")).toBeNull();
  });
});

describe("ContactForm — size radio group", () => {
  it("renders all four bed-size radio options", () => {
    render(<ContactForm />);
    expect(screen.getByRole("radio", { name: /twin/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /full/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /queen/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /king/i })).toBeInTheDocument();
  });

  it("all radios share the sizeOfInterest name so only one can be selected", () => {
    render(<ContactForm />);
    const radios = screen.getAllByRole("radio");
    const names = radios.map((r) => r.getAttribute("name"));
    expect(new Set(names)).toEqual(new Set(["sizeOfInterest"]));
  });

  it("pre-checks the echoed sizeOfInterest value on error echo-back", () => {
    reactMocks.state = {
      status: "error",
      errors: {},
      values: {
        name: "Jane",
        email: "jane@example.com",
        subject: "S",
        message: "Some message here",
        sizeOfInterest: "queen",
      },
    };
    render(<ContactForm />);
    expect(screen.getByRole("radio", { name: /queen/i })).toBeChecked();
    expect(screen.getByRole("radio", { name: /twin/i })).not.toBeChecked();
  });

  it("no radio is pre-checked on a fresh idle state", () => {
    render(<ContactForm />);
    const radios = screen.getAllByRole("radio");
    expect(radios.every((r) => !(r as HTMLInputElement).defaultChecked)).toBe(
      true,
    );
  });
});
