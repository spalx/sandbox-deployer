import { useToast } from 'primevue/usetoast';

export function useNotify() {
  const toast = useToast();

  return {
    notifyError: (summary: string, detail: string) => toast.add({ severity: 'error', summary, detail, life: 8000 }),
    notifySuccess: (summary: string) => toast.add({ severity: 'success', summary, life: 4000 }),
  };
}
