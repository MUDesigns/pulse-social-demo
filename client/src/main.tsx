import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { routeTree } from './routeTree.gen'
import { AppFeedback } from './components/app-feedback'
import { AuthProvider } from './components/auth-provider'
import { PresenceProvider } from './components/presence-provider'
import { emitToast } from './lib/feedback'
import './styles.css'

// Set up a Router instance
const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  scrollRestoration: true,
})

const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: (_data, _variables, _context, mutation) => {
      const successMessage =
        (mutation.options.meta as { successMessage?: string } | undefined)
          ?.successMessage ?? null

      if (successMessage) {
        emitToast('success', successMessage)
      }
    },
    onError: (error, _variables, _context, mutation) => {
      const errorMessage =
        (mutation.options.meta as { errorMessage?: string } | undefined)
          ?.errorMessage ??
        (error instanceof Error ? error.message : 'Action failed. Please try again.')

      emitToast('error', errorMessage)
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
})

// Register things for typesafety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const rootElement = document.getElementById('app')!

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement)
  root.render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <PresenceProvider>
            <RouterProvider router={router} />
            <AppFeedback />
          </PresenceProvider>
        </AuthProvider>
        <ReactQueryDevtools buttonPosition="bottom-left" initialIsOpen={false} />
      </QueryClientProvider>
    </React.StrictMode>,
  )
}
