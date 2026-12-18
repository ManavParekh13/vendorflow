import { Link } from 'react-router';
import { ROLE_LABELS } from '@/components/layout/nav';
import { formatDateTime } from '@/lib/format';
import { actionLabel, describeActivity } from './activity';

/** Compact list of activity entries (dashboard). */
export function ActivityFeed({ logs }) {
  return (
    <ul className="grid gap-3">
      {logs.map((log) => {
        const { name, change, to } = describeActivity(log);
        return (
          <li key={log._id} className="grid gap-0.5 text-sm">
            <p className="font-medium text-navy">
              {actionLabel(log.action)}{' '}
              {name &&
                (to ? (
                  <Link to={to} className="font-mono text-primary hover:underline">
                    {name}
                  </Link>
                ) : (
                  <span className="font-mono">{name}</span>
                ))}
            </p>
            {change && <p className="wrap-anywhere text-muted-foreground">{change}</p>}
            <p className="text-xs text-muted-foreground">
              {formatDateTime(log.createdAt)} · {log.actorId?.name ?? 'Unknown user'}
              {log.actorId?.role && ` (${ROLE_LABELS[log.actorId.role]})`}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
