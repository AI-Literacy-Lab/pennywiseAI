import type { ButtonHTMLAttributes, PropsWithChildren, ReactNode } from 'react';

type ButtonProps = PropsWithChildren<ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary';
}>;

export function Button({ variant = 'secondary', className = '', children, ...props }: ButtonProps) {
  return <button className={`btn btn-${variant} ${className}`.trim()} {...props}>{children}</button>;
}

export function SectionTitle({ title, description, action }: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return <div className="card-head">
    <div><h2>{title}</h2>{description && <p className="muted">{description}</p>}</div>
    {action}
  </div>;
}
