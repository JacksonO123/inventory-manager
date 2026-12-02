import {
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Package,
  Search,
  Send,
  ShieldCheck,
  Users
} from 'lucide-react';
import { getGT } from 'gt-next/server';
import { T } from 'gt-next';
import { cn } from 'cn';
import { SignInButton } from './SignInButton';

type GTFunction = (message: string, options?: Record<string, unknown>) => string;

function getSteps(gt: GTFunction) {
  return [
    {
      icon: Search,
      title: gt('Find an item'),
      body: gt(
        'Browse what each club and residence hall has to lend, and check its calendar to see when it is free.'
      )
    },
    {
      icon: Send,
      title: gt('Request a time'),
      body: gt(
        'Pick a start and end time and send a reservation request. It stays pending until someone reviews it.'
      )
    },
    {
      icon: CheckCircle2,
      title: gt('Get approved'),
      body: gt(
        'An admin of the organization accepts or cancels the request, and the calendar updates for everyone.'
      )
    }
  ];
}

function getFeatures(gt: GTFunction) {
  return [
    {
      icon: Building2,
      title: gt('Many organizations, one place'),
      body: gt(
        'Every club and residence hall gets its own space, with its own items, members and admins.'
      )
    },
    {
      icon: Package,
      title: gt('Item status at a glance'),
      body: gt('Each item is marked available, booked, or out of service.')
    },
    {
      icon: CalendarDays,
      title: gt('Calendars per item'),
      body: gt('See every reservation on a calendar and spot open slots.')
    },
    {
      icon: ClipboardList,
      title: gt('Request review'),
      body: gt('Admins see incoming requests in one list and accept or cancel them in a click.')
    },
    {
      icon: Users,
      title: gt('Member management'),
      body: gt(
        'Add members to an organization and give them positions, so only your residents and members can borrow.'
      )
    },
    {
      icon: ShieldCheck,
      title: gt('Roles and permissions'),
      body: gt(
        'Super admins create organizations and appoint admins who run their own organizations.'
      )
    }
  ];
}

export async function LandingPage() {
  const gt = await getGT();
  return (
    <main className="flex-1 min-h-0 overflow-y-auto">
      <Hero gt={gt} />
      <HowItWorks gt={gt} />
      <Features gt={gt} />
      <ClosingCta gt={gt} />
    </main>
  );
}

function Hero({ gt }: { gt: GTFunction }) {
  return (
    <section className="relative overflow-hidden border-b bg-linear-to-b from-accent/60 to-background">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 md:px-12 lg:grid-cols-2 lg:py-28">
        <div className="flex flex-col gap-6">
          <span className="w-fit rounded-full border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
            <T>For university clubs and residence halls</T>
          </span>
          <h2 className="text-4xl font-semibold tracking-tight text-balance md:text-5xl">
            <T>Borrow what your campus already owns.</T>
          </h2>
          <p className="max-w-xl text-lg text-muted-foreground text-pretty">
            <T>
              Inventory Manager keeps track of every item your clubs and residence halls lend out, who has it, and when it comes back, so borrowing takes a request instead of a group chat.
            </T>
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <SignInButton />
            <a
              href="#how-it-works"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              <T>See how it works</T>
            </a>
          </div>
        </div>
        <ProductPreview gt={gt} />
      </div>
    </section>
  );
}

const previewItems = [
  { name: 'Camping tent (4 person)', org: 'Outdoors Club', status: 'available' },
  { name: 'Portable projector', org: 'North Hall', status: 'booked' },
  { name: 'Folding tables ×6', org: 'Student Union', status: 'available' },
  { name: 'Speaker system', org: 'Music Society', status: 'out_of_service' }
] as const;

const statusClass = {
  available: 'bg-chart-4/15 text-chart-4',
  booked: 'bg-primary/10 text-primary',
  out_of_service: 'bg-destructive/10 text-destructive'
} as const;

function statusLabelFor(status: (typeof previewItems)[number]['status'], gt: GTFunction) {
  switch (status) {
    case 'available':
      return gt('Available');
    case 'booked':
      return gt('Booked');
    case 'out_of_service':
      return gt('Out of service');
  }
}

// A static, illustrative mock of the app's item list and calendar. Not live data.
function ProductPreview({ gt }: { gt: GTFunction }) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  return (
    <div aria-hidden className="relative">
      <div className="rounded-2xl border bg-card p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-medium">
            <T>Items</T>
          </span>
          <span className="text-xs text-muted-foreground">
            <T>4 organizations</T>
          </span>
        </div>
        <ul className="flex flex-col divide-y rounded-xl border">
          {previewItems.map((item) => (
            <li key={item.name} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="flex flex-col">
                <span className="text-sm font-medium">{item.name}</span>
                <span className="text-xs text-muted-foreground">{item.org}</span>
              </div>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
                  statusClass[item.status]
                )}
              >
                {statusLabelFor(item.status, gt)}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute -bottom-8 -left-6 hidden w-72 rounded-2xl border bg-card p-4 shadow-xl sm:block">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium">
          <CalendarDays className="size-4 text-primary" />
          <T>Portable projector</T>
        </div>
        <div className="grid grid-cols-5 gap-1 text-center text-[0.7rem] text-muted-foreground">
          {days.map((d) => (
            <span key={d}>{d}</span>
          ))}
          <div className="col-span-2 rounded-md bg-primary/15 py-2 text-primary">
            <T>Accepted</T>
          </div>
          <div className="rounded-md bg-muted py-2">—</div>
          <div className="col-span-2 rounded-md border border-dashed border-primary/40 py-2 text-primary">
            <T>Pending</T>
          </div>
        </div>
      </div>
    </div>
  );
}

function HowItWorks({ gt }: { gt: GTFunction }) {
  const steps = getSteps(gt);
  return (
    <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-4 px-6 py-20 md:px-12">
      <SectionHeading
        eyebrow={gt('How it works')}
        title={gt('From request to pickup in three steps')}
      />
      <ol className="mt-12 grid gap-6 md:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.title} className="flex flex-col gap-3 rounded-xl border bg-card p-6">
            <div className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {i + 1}
              </span>
              <step.icon className="size-5 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-medium">{step.title}</h3>
            <p className="text-sm text-muted-foreground">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Features({ gt }: { gt: GTFunction }) {
  const features = getFeatures(gt);
  return (
    <section className="border-y bg-muted">
      <div className="mx-auto max-w-6xl px-6 py-20 md:px-12">
        <SectionHeading
          eyebrow={gt('Features')}
          title={gt('Built for the people who lend, too')}
          body={gt('Admins get the tools to keep their inventory in order without a spreadsheet.')}
        />
        <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="flex gap-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent">
                <f.icon className="size-5 text-accent-foreground" />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-medium">{f.title}</h3>
                <p className="text-sm text-muted-foreground">{f.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ClosingCta({ gt }: { gt: GTFunction }) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-6 py-20 text-center">
      <h2 className="text-3xl font-semibold tracking-tight">
        <T>Ready to borrow something?</T>
      </h2>
      <p className="text-muted-foreground">
        <T>
          Sign in with your Google account to see the items and organizations you have access to.
        </T>
      </p>
      <SignInButton>
        <T>Get started</T>
      </SignInButton>
    </section>
  );
}

function SectionHeading({
  eyebrow,
  title,
  body
}: {
  eyebrow: string;
  title: string;
  body?: string;
}) {
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <span className="text-sm font-medium text-primary">{eyebrow}</span>
      <h2 className="text-3xl font-semibold tracking-tight text-balance">{title}</h2>
      {body && <p className="text-muted-foreground">{body}</p>}
    </div>
  );
}
