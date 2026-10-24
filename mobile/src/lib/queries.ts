import {
  QueryClient,
  useMutation,
  UseMutationOptions,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, errorMessage, isApiError } from './api';
import type { Paginated } from './types';
import { showError } from '@/components/ui/dialogs';
import { toast } from './toast';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // No reintenta errores de negocio (4xx), solo fallas de red/servidor.
      retry: (count, error) => count < 2 && !(isApiError(error) && error.status >= 400 && error.status < 500),
    },
  },
});

/** Retrasa un valor (para buscar mientras se escribe sin saturar la API). */
export function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Consulta paginada simple (primera página, hasta 50 resultados). */
export function useList<T>(key: unknown[], path: string, params: Record<string, string | number | undefined> = {}) {
  return useQuery({
    queryKey: [...key, params],
    queryFn: () => api.get<Paginated<T>>(path, { pageSize: 50, ...params }),
    select: (d) => d.items,
  });
}

export function useDetail<T>(key: unknown[], path: string, enabled = true) {
  return useQuery({ queryKey: key, queryFn: () => api.get<T>(path), enabled });
}

/**
 * Mutación que muestra el error del servidor al usuario e invalida las consultas indicadas.
 * Tras cualquier cambio se invalida también el dashboard para que sus cifras sigan reales.
 */
export function useAction<TData, TVars = void>(
  fn: (vars: TVars) => Promise<TData>,
  opts: {
    invalidate?: unknown[][];
    onSuccess?: (data: TData) => void;
    silentErrors?: string[];
    /** Mensaje breve de confirmación al terminar bien (p. ej. "Pago cancelado"). */
    success?: string;
  } &
    Omit<UseMutationOptions<TData, unknown, TVars>, 'mutationFn' | 'onSuccess'> = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      for (const key of [...(opts.invalidate ?? []), ['dashboard']]) void qc.invalidateQueries({ queryKey: key });
      if (opts.success) toast(opts.success);
      opts.onSuccess?.(data);
    },
    onError: (e) => {
      if (isApiError(e) && opts.silentErrors?.includes(e.code)) return;
      showError(errorMessage(e));
    },
  });
}
