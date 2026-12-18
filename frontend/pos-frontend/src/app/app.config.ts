import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { AuthStore } from './core/stores/auth.store';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { isPublicPrivacyPath } from './core/utils/public-privacy-path';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideAnimations(),
    provideHttpClient(withInterceptors([authInterceptor])),

    provideAppInitializer(() => {
      const store = inject(AuthStore);
      const path = location.pathname.replace(/\/+$/, '');
      if (path.startsWith('/platform/') || path === '/login'
        || path === '/recover-access' || path === '/recover-access/complete' || isPublicPrivacyPath(path)) {
        store.markLoaded();
        return;
      }

      if (store.hasSessionToken()) {
        return store.loadMe();
      }

      store.markLoaded();
      return;
    }),
  ],
};
