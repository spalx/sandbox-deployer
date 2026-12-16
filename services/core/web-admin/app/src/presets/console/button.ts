import type { ButtonPassThroughOptions } from 'primevue/button';

function coloursOf(severity: string | null | undefined, variant: 'filled' | 'outlined' | 'text'): string {
  const isDanger = severity === 'danger';
  if (variant === 'filled') {
    return isDanger
      ? 'bg-bad text-on-bad enabled:hover:bg-bad-hover'
      : 'bg-accent text-on-accent enabled:hover:bg-accent-hover';
  }
  const ink = isDanger ? 'text-bad enabled:hover:bg-bad-soft' : 'text-accent enabled:hover:bg-accent-soft';
  return variant === 'outlined' ? `border border-edge bg-panel ${ink}` : ink;
}

const button: ButtonPassThroughOptions = {
  root: ({ props }) => ({
    class: [
      'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap',
      'transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50',
      props.label ? (props.size === 'small' ? 'h-9 px-3' : 'h-11 px-4') : props.size === 'small' ? 'size-9' : 'size-11',
      coloursOf(props.severity, props.text ? 'text' : props.outlined ? 'outlined' : 'filled'),
    ],
  }),
  loadingIcon: { class: 'animate-spin' },
};

export default button;
