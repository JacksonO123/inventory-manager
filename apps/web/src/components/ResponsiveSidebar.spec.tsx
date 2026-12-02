import { act, fireEvent, render, screen } from '@testing-library/react';
import { ResponsiveSidebar } from './ResponsiveSidebar';
import { useSidebarToggle } from '../hooks/use-sidebar-toggle';

// The component calls useGT() (gt-next), which requires a <GTProvider> at the
// root of the tree. In unit tests we render in isolation, so we stub useGT to a
// passthrough (source strings are returned unchanged) while preserving the rest
// of the gt-next module.
jest.mock('gt-next', () => ({
  ...jest.requireActual('gt-next'),
  useGT: () => (message: string) => message
}));

// A stand-in sidebar that consumes the toggle from context, mirroring how
// OrgSidebar renders the toggle to the left of the create-org button.
function ContextSidebar() {
  const { toggle } = useSidebarToggle();
  return (
    <div className="flex gap-2">
      {toggle}
      <div>Sidebar</div>
    </div>
  );
}

type MockListener = (event: { matches: boolean }) => void;

function mockMatchMedia(initialMatches: boolean) {
  const listeners: MockListener[] = [];
  const mql: {
    matches: boolean;
    addEventListener: (type: string, listener: MockListener) => void;
    removeEventListener: (type: string, listener: MockListener) => void;
  } = {
    matches: initialMatches,
    addEventListener: (_type, listener) => {
      listeners.push(listener);
    },
    removeEventListener: (_type, listener) => {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    }
  };

  Object.defineProperty(window, 'matchMedia', {
    value: (_query: string) => mql,
    writable: true,
    configurable: true
  });

  function setMatches(matches: boolean) {
    mql.matches = matches;
    listeners.forEach((listener) => listener({ matches }));
  }

  return { setMatches };
}

function renderSidebar() {
  return render(
    <ResponsiveSidebar sidebar={<div>Sidebar</div>}>
      <div>Content</div>
    </ResponsiveSidebar>
  );
}

// The drawer is the element that slides the sidebar in and out. Walk up from
// the sidebar content to the element carrying the drawer classes, since the
// sidebar may nest the content in its own wrappers.
function getDrawer() {
  const sidebar = screen.getByText('Sidebar');
  let drawer: HTMLElement | null = sidebar.parentElement;
  while (drawer !== null && !drawer.className.includes('w-72')) {
    drawer = drawer.parentElement;
  }
  if (drawer === null) {
    throw new Error('Expected the drawer to be rendered');
  }
  return drawer;
}

describe('ResponsiveSidebar', () => {
  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it('shows the sidebar next to the content on desktop', () => {
    mockMatchMedia(false);
    renderSidebar();

    expect(screen.getByText('Sidebar')).not.toBeNull();
    expect(screen.getByText('Content')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Toggle sidebar' })).toBeNull();
  });

  it('hides the sidebar behind a toggle on mobile', () => {
    mockMatchMedia(true);
    renderSidebar();

    expect(screen.getByText('Content')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Toggle sidebar' })).not.toBeNull();
    expect(getDrawer().className).toContain('-translate-x-full');
    expect(getDrawer().hasAttribute('inert')).toBe(true);
  });

  it('opens the sidebar when the toggle is clicked on mobile', () => {
    mockMatchMedia(true);
    renderSidebar();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle sidebar' }));

    expect(getDrawer().className).toContain('translate-x-0');
    expect(getDrawer().hasAttribute('inert')).toBe(false);
  });

  it('closes the sidebar when the backdrop is clicked on mobile', () => {
    mockMatchMedia(true);
    const { container } = renderSidebar();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
    const backdrop = container.querySelector('[aria-hidden="true"]');
    if (backdrop === null) {
      throw new Error('Expected the backdrop to be rendered');
    }
    fireEvent.click(backdrop);

    expect(getDrawer().className).toContain('-translate-x-full');
  });

  it('closes the sidebar when Escape is pressed on mobile', () => {
    mockMatchMedia(true);
    renderSidebar();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(getDrawer().className).toContain('-translate-x-full');
  });

  it('switches to the desktop layout when the viewport grows past the mobile size', () => {
    const { setMatches } = mockMatchMedia(true);
    renderSidebar();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
    expect(getDrawer().className).toContain('translate-x-0');

    act(() => setMatches(false));
    expect(screen.getByText('Sidebar')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Toggle sidebar' })).toBeNull();
  });

  it('provides the toggle to the sidebar via context on mobile', () => {
    mockMatchMedia(true);
    render(
      <ResponsiveSidebar sidebar={<ContextSidebar />}>
        <div>Content</div>
      </ResponsiveSidebar>
    );

    // The floating opener plus the context-provided toggle inside the drawer.
    // `hidden: true` so the drawer's (inert when closed) toggle is included.
    const toggles = screen.getAllByRole('button', { name: 'Toggle sidebar', hidden: true });
    expect(toggles).toHaveLength(2);

    // The context-provided toggle lives inside the drawer, in normal flow
    // (not absolutely positioned), to the left of the sidebar content.
    const drawerToggle = toggles.find((button) => getDrawer().contains(button));
    expect(drawerToggle).toBeDefined();
    expect(drawerToggle!.className).not.toContain('absolute');
  });

  it('covers the floating opener with the drawer when open on mobile', () => {
    mockMatchMedia(true);
    renderSidebar();

    const opener = screen.getByRole('button', { name: 'Toggle sidebar' });
    const drawer = getDrawer();

    // The drawer stacks above the floating opener so it covers it when open.
    expect(drawer.className).toContain('z-50');
    expect(opener.className).toContain('z-40');

    fireEvent.click(opener);
    expect(opener.hasAttribute('inert')).toBe(true);
  });
});
