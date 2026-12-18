/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useLayoutEffect, useRef } from 'react';
import { initAiFab } from './accounting/askAssistant';
import { accInit } from './accounting/coaAndReports';
import { initCloudListeners } from './backup/backupCrypto';
import { populateCaseItemsSelect, populateDoctorSelect } from './cases/casesService';
import { renderDashboard, switchTab } from './dashboard/dashboardService';
import { initLicenseGate } from './security/licenseGate';
import { checkLockOnStartup, initPinLockEvents } from './security/pinLock';
import { rnRender, sdRender } from './statements/casesDetailReport';
import {
  applyCustomization,
  initAutoLockAndPrivacyListeners,
  migrateCustomizerCols
} from './statements/customizer';
import { migrateDesignerSettings } from './statements/designer';
import { initPrintPaginator } from './statements/printPaginator';
import { initLabStore, initStorageLifecycle, loadData } from './storage/labStore';
import { initFirebaseSync } from './sync/firebaseSync';
import { APP_SHELL_HTML } from './ui/appTemplate';
import { initUxEnhancements } from './ui/uxEnhancements';
import { registerWindowGlobals } from './ui/windowGlobals';
import { cfg } from './utils/dom';
import { enableEnterAsNext, initWorkDate } from './utils/branding';

export default function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const bootedRef = useRef(false);

  useLayoutEffect(() => {
    if (bootedRef.current || !hostRef.current) return;
    bootedRef.current = true;

    hostRef.current.innerHTML = APP_SHELL_HTML;
    registerWindowGlobals();

    let cancelled = false;
    (async () => {
      try {
        await initLabStore();
      } catch (e) {
        console.warn('initLabStore error:', e);
      }
      if (cancelled) return;

      loadData();
      accInit();
      initLicenseGate();
      initPinLockEvents();
      checkLockOnStartup();
      initWorkDate();
      applyCustomization();
      migrateCustomizerCols();
      migrateDesignerSettings();
      initPrintPaginator();
      initAutoLockAndPrivacyListeners();
      initStorageLifecycle();
      initCloudListeners();
      initFirebaseSync();
      initUxEnhancements();
      initAiFab();

      rnRender();
      sdRender();

      enableEnterAsNext('case-form');
      enableEnterAsNext('entity-form');
      enableEnterAsNext('finance-form');

      renderDashboard();
      populateDoctorSelect();
      populateCaseItemsSelect();

      const startTab = cfg().startTab;
      if (startTab && startTab !== 'home') {
        switchTab(startTab);
      }
      try {
        if (typeof (window as any).ssRefreshAll === 'function') {
          (window as any).ssRefreshAll();
        }
      } catch (_) {}
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return <div ref={hostRef} className="contents" />;
}
