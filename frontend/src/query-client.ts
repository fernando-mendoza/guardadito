// One QueryClient for the whole app; the provider in app/_layout.tsx uses
// this instance. Import it for cache calls outside components, for example
// queryClient.invalidateQueries or setQueryData in websocket or push
// handlers; inside components useQueryClient() returns this same instance.
import { QueryClient } from "@tanstack/react-query";

// One retry is enough: the RPC layer already retries a rate-limited request with backoff,
// and the default of three retries multiplies the traffic exactly when the server is refusing it.
export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
