import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

function StatusPage({ code, title, message }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm font-semibold text-primary">{code}</p>
      <h1 className="text-2xl font-semibold text-navy">{title}</h1>
      <p className="max-w-md text-sm text-muted-foreground">{message}</p>
      <Button asChild className="mt-2">
        <Link to="/">Go to dashboard</Link>
      </Button>
    </div>
  );
}

export const ForbiddenPage = () => (
  <StatusPage
    code="403"
    title="You do not have access"
    message="Your role does not allow this page."
  />
);

export const NotFoundPage = () => (
  <StatusPage
    code="404"
    title="Page not found"
    message="The address may be wrong, or the page has moved."
  />
);
