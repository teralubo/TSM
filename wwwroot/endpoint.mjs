const categories = ['Security', 'Applications', 'Network', 'Certificates', 'System', 'Restrictions', 'Users', 'Device Information']
const restrictions = [
 ['no_add_user', 'Add users'], ['no_remove_user', 'Remove users'], ['no_add_managed_profile', 'Managed profiles'],
 ['no_modify_accounts', 'Modify accounts'], ['no_install_apps', 'Install applications'], ['no_uninstall_apps', 'Uninstall applications'],
 ['no_install_unknown_sources', 'Unknown app sources'], ['no_config_wifi', 'Configure Wi-Fi'], ['no_config_bluetooth', 'Configure Bluetooth'],
 ['no_bluetooth', 'Bluetooth'], ['no_usb_file_transfer', 'USB file transfer'], ['no_safe_boot', 'Safe boot'],
 ['no_factory_reset', 'Factory reset from Settings'], ['no_config_date_time', 'Configure date and time'],
 ['no_config_location', 'Configure location'], ['no_share_location', 'Share location'],
 ['no_config_mobile_networks', 'Configure mobile networks'], ['no_cellular_2g', '2G cellular'],
 ['no_debugging_features', 'Debugging features'], ['no_config_vpn', 'Configure VPN'],
 ['no_config_private_dns', 'Private DNS'], ['no_config_tethering', 'Tethering'],
 ['no_outgoing_calls', 'Outgoing calls'], ['no_sms', 'SMS']
]
const settingNames = ['screen_brightness', 'screen_off_timeout', 'accelerometer_rotation', 'font_scale']

export function endpointPanel(root, {language, report, signal}) {
 const pl = language === 'pl'
 const t = (en, polish) => pl ? polish : en
 let activeView = 'information'
 let inventoryQuery = ''
 const selectedBatch = new Map()
 const node = (parent, tag, content = '', className = '') => {
  const element = document.createElement(tag)
  element.textContent = content
  element.className = className
  parent.append(element)
  return element
 }
 const api = async (action, input = {}) => {
  const response = await fetch('/api/endpoint/v1/admin/' + action, {
   method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(input), signal
  })
  if (response.status === 401) location.reload()
  if (!response.ok) throw new Error(t('Endpoint request failed', 'Operacja Endpoint nie powiodła się') + ' (' + response.status + ')')
  return response.status === 204 ? null : response.json()
 }
 const button = (parent, label, action, className = '') => {
  const control = node(parent, 'button', label, className)
  control.type = 'button'
  control.onclick = async () => {
   control.disabled = true
   try { await action() }
   catch (error) { if (error.name !== 'AbortError' && !signal?.aborted) report(error.message) }
   finally { control.disabled = false }
  }
  return control
 }
 const date = timestamp => timestamp ? new Date(timestamp * 1000).toLocaleString(language) : '—'
 const yesNo = value => value == null ? '—' : value ? t('Yes', 'Tak') : t('No', 'Nie')
 const states = {
  pending: t('Pending', 'Oczekujące'), applied: t('Applied', 'Zastosowane'), error: t('Error', 'Błąd'),
  denied: t('Denied', 'Odmowa'), cancelled: t('Cancelled', 'Anulowane'), interrupted: t('Interrupted', 'Przerwane'),
  expired: t('Expired', 'Wygasłe'), superseded: t('Superseded', 'Zastąpione')
 }
 const categoryName = name => ({
  Security: t('Security', 'Bezpieczeństwo'), Applications: t('Applications', 'Aplikacje'),
  Network: t('Network', 'Sieć'), Certificates: t('Certificates', 'Certyfikaty'),
  System: t('System', 'System'), Restrictions: t('Restrictions', 'Ograniczenia'),
  Users: t('Users', 'Użytkownicy'),
  'Device Information': t('Device Information', 'Informacje o urządzeniu'),
  Hardware: t('Hardware', 'Sprzęt'), Capabilities: t('Capabilities', 'Możliwości'), Diagnostics: t('Diagnostics', 'Diagnostyka')
 })[name] ?? name
 const labelName = name => ({
  localManagementEnabled: t('Local management', 'Zarządzanie lokalne'),
  screenCaptureDisabled: t('Screen capture', 'Przechwytywanie ekranu'), cameraDisabled: t('Camera', 'Aparat'),
  keyguardDisabledFeatures: t('Keyguard feature mask', 'Maska funkcji ekranu blokady'),
  passwordMinimumLength: t('Minimum password length', 'Minimalna długość hasła'),
  passwordMinimumLetters: t('Minimum letters', 'Minimalna liczba liter'),
  passwordMinimumNumeric: t('Minimum numeric characters', 'Minimalna liczba cyfr'),
  passwordMinimumSymbols: t('Minimum symbols', 'Minimalna liczba symboli'),
  passwordHistoryLength: t('Password history length', 'Historia poprzednich haseł'),
  maximumTimeToLock: t('Maximum time to lock', 'Maksymalny czas do blokady'),
  passwordExpirationTimeout: t('Password expiration timeout', 'Czas ważności hasła'),
  requiredPasswordComplexity: t('Required password complexity (0–4)', 'Wymagana złożoność hasła (0–4)'),
  applicationHidden: t('Hide application', 'Ukryj aplikację'), packagesSuspended: t('Suspend applications', 'Zawieś aplikacje'),
  uninstallBlocked: t('Block uninstall', 'Zablokuj odinstalowanie'), permissionGrant: t('Runtime permission', 'Uprawnienie aplikacji'),
  defaultSmsApplication: t('Default SMS application', 'Domyślna aplikacja SMS'),
  accountManagementDisabled: t('Account type management', 'Zarządzanie typem konta'),
  keyguardDisabled: t('Disable lock screen', 'Wyłącz ekran blokady'),
  passwordMinimumLowerCase: t('Minimum lowercase characters', 'Minimalna liczba małych liter'),
  passwordMinimumUpperCase: t('Minimum uppercase characters', 'Minimalna liczba wielkich liter'),
  passwordMinimumNonLetter: t('Minimum non-letter characters', 'Minimalna liczba znaków niebędących literami'),
  passwordQuality: t('Password quality', 'Jakość hasła'), maximumFailedPasswordsForWipe: t('Failed attempts before wipe', 'Błędne próby przed wymazaniem'),
  requiredStrongAuthTimeout: t('Strong authentication timeout', 'Limit czasu silnego uwierzytelnienia'),
  defaultDialerApplication: t('Default dialer application', 'Domyślna aplikacja telefonu'),
  installExistingPackage: t('Install existing app', 'Zainstaluj istniejącą aplikację'), enableSystemApp: t('Enable system app', 'Włącz aplikację systemową'),
  keepUninstalledPackages: t('Retain uninstalled app packages', 'Zachowaj pakiety odinstalowanych aplikacji'),
  applicationRestrictions: t('Managed app restrictions', 'Zarządzane ograniczenia aplikacji'), clearApplicationUserData: t('Clear app data', 'Wyczyść dane aplikacji'),
  backupServiceEnabled: t('Device backup service', 'Kopia zapasowa urządzenia'), appFunctionsPolicy: t('App functions access', 'Dostęp do funkcji aplikacji'),
  nearbyAppStreamingPolicy: t('Nearby app streaming', 'Strumieniowanie aplikacji w pobliżu'),
  nearbyNotificationStreamingPolicy: t('Nearby notification streaming', 'Strumieniowanie powiadomień w pobliżu'),
  credentialManagerPolicy: t('Credential manager access', 'Dostęp do menedżera poświadczeń'),
  locationEnabled: t('Location services', 'Usługi lokalizacji'), minimumRequiredWifiSecurityLevel: t('Minimum Wi-Fi security', 'Minimalne zabezpieczenia Wi-Fi'),
  meteredDataDisabledPackages: t('Block metered data for apps', 'Zablokuj dane taryfowe dla aplikacji'),
  configuredNetworksLockdown: t('Protect managed Wi-Fi networks', 'Chroń zarządzane sieci Wi-Fi'),
  globalPrivateDnsMode: t('Private DNS mode', 'Tryb prywatnego DNS'),
  uninstallAllUserCaCertificates: t('Remove all user CA certificates', 'Usuń wszystkie certyfikaty CA użytkownika'),
  keyPairManagement: t('Device-generated key pair', 'Klucz wygenerowany na urządzeniu'),
  userManagement: t('Manage local Android users', 'Zarządzaj lokalnymi użytkownikami Androida'),
  logoutEnabled: t('Enable system return to primary user', 'Włącz systemowy powrót do użytkownika głównego'),
  systemUpdatePolicy: t('System update schedule', 'Harmonogram aktualizacji systemu'), organizationColor: t('Organization color', 'Kolor organizacji'),
  deviceOwnerLockScreenInfo: t('Device owner lock-screen information', 'Informacja właściciela na ekranie blokady'),
  longSupportMessage: t('Long support message', 'Długa wiadomość pomocy'), startUserSessionMessage: t('User session start message', 'Wiadomość po rozpoczęciu sesji'),
  endUserSessionMessage: t('User session end message', 'Wiadomość po zakończeniu sesji'),
  lockNow: t('Lock device now', 'Zablokuj urządzenie teraz'), reboot: t('Reboot device', 'Uruchom urządzenie ponownie'),
  contentProtectionPolicy: t('Content protection', 'Ochrona treści'),
  lockTaskPackages: t('Lock task packages', 'Aplikacje trybu kiosku'), globalProxy: t('Global proxy', 'Globalny proxy'),
  lockTaskFeatures: t('Lock task features', 'Funkcje trybu kiosku'),
  alwaysOnVpn: t('Always-on VPN', 'Zawsze aktywny VPN'), wifiSsidPolicy: t('Wi-Fi SSID policy', 'Polityka nazw sieci Wi-Fi'),
  networkLoggingEnabled: t('Network logging', 'Logowanie sieci'), installCaCertificate: t('Install CA certificate', 'Zainstaluj certyfikat CA'),
  removeCaCertificate: t('Remove CA certificate', 'Usuń certyfikat CA'), timeZone: t('Time zone', 'Strefa czasowa'),
  autoTimeEnabled: t('Automatic time', 'Automatyczny czas'), autoTimeZoneEnabled: t('Automatic time zone', 'Automatyczna strefa czasowa'),
  masterVolumeMuted: t('Mute master volume', 'Wycisz dźwięk'), usbDataSignalingEnabled: t('USB data signaling', 'Transmisja danych USB'),
  systemSetting: t('System setting', 'Ustawienie systemowe'), userRestriction: t('User restriction', 'Ograniczenie użytkownika'),
  userControlDisabledPackages: t('Block user control of apps', 'Zablokuj zarządzanie aplikacjami przez użytkownika'),
  permittedInputMethods: t('Permitted input methods', 'Dozwolone metody wprowadzania'),
  permittedAccessibilityServices: t('Permitted accessibility services', 'Dozwolone usługi ułatwień dostępu'),
  permissionPolicy: t('Runtime permission policy', 'Polityka uprawnień aplikacji'),
  preferentialNetworkServiceEnabled: t('Preferential network service', 'Preferencyjna usługa sieciowa'),
  commonCriteriaModeEnabled: t('Common Criteria mode', 'Tryb Common Criteria'),
  organizationName: t('Organization name', 'Nazwa organizacji'), supportMessage: t('Lock-screen support message', 'Wiadomość na ekranie blokady'),
  statusBarDisabled: t('Disable status bar', 'Wyłącz pasek stanu'), securityLoggingEnabled: t('Security logging', 'Logowanie bezpieczeństwa'),
  factoryReset: t('Factory reset', 'Reset fabryczny')
 })[name] ?? name
 const policyDescription = (name, label) => ({
  keyguardDisabled: t('Disables the lock screen. This can prevent normal access until policy is cleared.', 'Wyłącza ekran blokady i może utrudnić zwykły dostęp do czasu cofnięcia polityki.'),
  maximumFailedPasswordsForWipe: t('Sets the system wipe threshold after incorrect unlock attempts.', 'Ustawia próg systemowego wymazania po błędnych próbach odblokowania.'),
  clearApplicationUserData: t('Clears selected app data. The app cannot reliably clear its own data.', 'Czyści dane wybranej aplikacji. System może odmówić czyszczenia danych tej aplikacji.'),
  locationEnabled: t('Controls global location availability for users.', 'Steruje globalną dostępnością lokalizacji użytkownikom.'),
  minimumRequiredWifiSecurityLevel: t('Rejects Wi-Fi networks below the selected security level.', 'Odrzuca sieci Wi-Fi poniżej wybranego poziomu zabezpieczeń.'),
  globalPrivateDnsMode: t('Requires opportunistic or specified-host DNS-over-TLS.', 'Wymaga oportunistycznego DNS-over-TLS lub wskazanego hosta.'),
  keyPairManagement: t('Generates or removes a non-exportable key in Android system KeyChain; private keys never leave the device.', 'Generuje lub usuwa nieeksportowalny klucz w systemowym KeyChain Androida; klucz prywatny nie opuszcza urządzenia.'),
  userManagement: t('Create, start, stop, switch, or remove a secondary user. Removing a user erases that user data.', 'Tworzy, uruchamia, zatrzymuje, przełącza lub usuwa użytkownika dodatkowego. Usunięcie kasuje jego dane.'),
  logoutEnabled: t('Keeps the system logout control available so a secondary user can return to the primary user.', 'Pozostawia systemowy przycisk wylogowania, który pozwala wrócić z użytkownika dodatkowego.'),
  systemUpdatePolicy: t('Schedules automatic, windowed, or postponed system updates; it does not install an update immediately.', 'Planuje automatyczne, okienkowe lub odroczone aktualizacje; nie instaluje aktualizacji natychmiast.'),
  lockNow: t('Locks the device immediately.', 'Natychmiast blokuje urządzenie.'), reboot: t('Restarts the device and interrupts active use.', 'Ponownie uruchamia urządzenie i przerywa bieżącą pracę.')
 })[name] ?? t(`Sets ${label.toLowerCase()} through Android DevicePolicyManager.`, `Ustawia „${label}” przez Android DevicePolicyManager.`)

 node(root, 'h2', 'Endpoint')
 const actions = node(root, 'div', '', 'row')
 const token = node(root, 'div', '', 'endpoint-token')
 const inventory = node(root, 'div', '', 'endpoint-devices')
 button(actions, t('Refresh', 'Odśwież'), refresh)
 button(actions, t('Create enrollment token', 'Utwórz token rejestracji'), async () => {
  token.replaceChildren()
  const value = await api('token')
  node(token, 'p', t('Valid until ', 'Ważny do ') + date(value.expires))
  const field = node(token, 'input')
  field.readOnly = true
  field.value = value.token
  field.setAttribute('aria-label', t('Enrollment token', 'Token rejestracji'))
  field.select()
  button(token, t('Hide token', 'Ukryj token'), () => token.replaceChildren())
  await refresh()
 })

 const field = (parent, label, kind = 'text', value = '') => {
  const wrapper = node(parent, 'label', '', 'endpoint-field')
  node(wrapper, 'span', label)
  const input = document.createElement(kind === 'textarea' ? 'textarea' : kind === 'select' ? 'select' : 'input')
  if (kind !== 'textarea' && kind !== 'select') input.type = kind
  input.value = value
  wrapper.append(input)
  return input
 }
 const select = (parent, label, values, value) => {
  const input = field(parent, label, 'select')
  for (const [optionValue, optionLabel] of values) {
   const option = document.createElement('option')
   option.value = optionValue
   option.textContent = optionLabel
   input.append(option)
  }
  input.value = value
  return input
 }
 const multi = (value, separator = ', ') => Array.isArray(value) ? value.join(separator) : value ?? '—'
 const stateValue = value => value === undefined ? '—' : typeof value === 'string' ? value : JSON.stringify(value)
 const policyState = value => value == null ? t('Not configured', 'Nie skonfigurowano') : typeof value === 'boolean'
  ? value ? t('Enabled', 'Włączone') : t('Disabled', 'Wyłączone') : stateValue(value)
 const requiresOperationConfirm = (definition, value) => definition?.destructive ||
  definition?.id === 'keyPairManagement' && value?.action === 'remove' ||
  definition?.id === 'userManagement' && ['create', 'remove', 'stop', 'switch'].includes(value?.action) ||
  definition?.id === 'alwaysOnVpn' && value?.enabled && value?.lockdown ||
  definition?.id === 'globalProxy' && value?.enabled ||
  definition?.id === 'globalPrivateDnsMode' && value?.mode === 'specified' ||
  definition?.id === 'userRestriction' && value?.enabled && ['no_config_wifi', 'no_config_vpn', 'no_config_mobile_networks'].includes(value?.restriction)

 function policyForm(card, device, definition, capabilitySet) {
  const line = node(card, 'div', '', 'endpoint-policy')
  const title = node(line, 'strong', labelName(definition.id))
  node(line, 'small', policyDescription(definition.id, labelName(definition.id)) + ' · Android API ' + (definition.minApi ?? 23) + '+', 'endpoint-muted')
  const apiMethod = definition.id === 'factoryReset' ? 'wipeData' : definition.id === 'lockNow' ? 'lockNow' :
   definition.id === 'reboot' ? 'reboot' : `set${definition.id[0].toUpperCase()}${definition.id.slice(1)}`
  node(line, 'small', t('API: DevicePolicyManager.', 'API: DevicePolicyManager.') + apiMethod + t('(); OEM behavior may vary.', '(); zachowanie OEM może się różnić.'), 'endpoint-muted')
  const form = node(line, 'div', '', 'endpoint-policy-form')
  const current = device.policies?.[definition.id]
  const desired = current?.desired
  let controls = {}
  let buildValue
  if (definition.type === 'boolean') {
   controls.enabled = select(form, t('Value', 'Wartość'), [['true', t('Enabled / blocked', 'Włączone / zablokowane')], ['false', t('Disabled / allowed', 'Wyłączone / dozwolone')]], String(desired ?? false))
   buildValue = () => controls.enabled.value === 'true'
  } else if (['passwordQuality', 'appFunctionsPolicy', 'nearbyAppStreamingPolicy', 'nearbyNotificationStreamingPolicy', 'contentProtectionPolicy', 'minimumRequiredWifiSecurityLevel'].includes(definition.id)) {
   const options = definition.id === 'passwordQuality'
    ? [['0', t('Unspecified', 'Nieokreślona')], ['32768', t('Biometric weak', 'Słabe biometryczne')], ['65536', t('Something', 'Dowolny wzór')], ['131072', t('Numeric', 'Numeryczne')], ['196608', t('Numeric complex', 'Złożone numeryczne')], ['262144', t('Alphabetic', 'Alfabetyczne')], ['327680', t('Alphanumeric', 'Alfanumeryczne')], ['393216', t('Complex', 'Złożone')]]
    : definition.id === 'appFunctionsPolicy'
     ? [['0', t('No policy', 'Bez polityki')], ['1', t('Disabled', 'Wyłączone')], ['2', t('Disabled across profiles', 'Wyłączone między profilami')]]
     : definition.id.startsWith('nearby')
      ? [['0', t('No policy', 'Bez polityki')], ['1', t('Disabled', 'Wyłączone')], ['2', t('Enabled', 'Włączone')], ['3', t('Same managed account only', 'Tylko to samo konto zarządzane')]]
      : definition.id === 'contentProtectionPolicy'
       ? [['0', t('No policy', 'Bez polityki')], ['1', t('Disabled', 'Wyłączone')], ['2', t('Enabled', 'Włączone')]]
       : [['0', t('Open networks allowed', 'Dozwolone sieci otwarte')], ['1', t('Personal security or higher', 'Zabezpieczenia osobiste lub wyższe')], ['2', t('Enterprise EAP or higher', 'Enterprise EAP lub wyższe')], ['3', t('Enterprise 192 bit only', 'Tylko Enterprise 192-bit')]]
   controls.number = select(form, t('Policy value', 'Wartość polityki'), options, String(desired ?? options[0][0]))
   buildValue = () => Number(controls.number.value)
  } else if (definition.type === 'integer') {
   controls.number = field(form, t('Value', 'Wartość'), 'number', desired ?? (definition.id === 'keyguardDisabledFeatures' ? '0' : '0'))
   controls.number.min = '0'
   controls.number.max = definition.id === 'requiredPasswordComplexity' ? '4' : definition.id.startsWith('passwordMinimum') ? '16' : '2147483647'
   buildValue = () => Number(controls.number.value)
  } else if (definition.type === 'string' || definition.type === 'text') {
   controls.text = field(form, t('Value', 'Wartość'), 'text', desired ?? (definition.id === 'timeZone' ? 'Etc/UTC' : ''))
   buildValue = () => controls.text.value
  } else if (definition.type === 'packageBoolean') {
   controls.packageName = field(form, t('Package name', 'Nazwa pakietu'), 'text', desired?.packageName ?? '')
   const prop = definition.id === 'applicationHidden' ? 'hidden' : definition.id === 'uninstallBlocked' ? 'blocked' : 'suspended'
   controls.enabled = select(form, t('Action', 'Działanie'), [['true', t('Yes', 'Tak')], ['false', t('No', 'Nie')]], String(desired?.[prop] ?? false))
   buildValue = () => ({packageName: controls.packageName.value.trim(), [prop]: controls.enabled.value === 'true'})
  } else if (definition.type === 'package') {
   controls.packageName = field(form, t('Package name', 'Nazwa pakietu'), 'text', desired?.packageName ?? '')
   buildValue = () => ({packageName: controls.packageName.value.trim()})
  } else if (definition.type === 'account') {
   controls.accountType = field(form, t('Account type', 'Typ konta'), 'text', desired?.accountType ?? '')
   controls.enabled = select(form, t('Block management', 'Zablokuj zarządzanie'), [['true', t('Yes', 'Tak')], ['false', t('No', 'Nie')]], String(desired?.disabled ?? true))
   buildValue = () => ({accountType: controls.accountType.value.trim(), disabled: controls.enabled.value === 'true'})
  } else if (definition.type === 'packagePolicy') {
   controls.mode = select(form, t('Access', 'Dostęp'), [['unrestricted', t('Unrestricted', 'Bez ograniczeń')], ['allow', t('Allow listed packages', 'Zezwól wskazanym pakietom')], ['deny', t('Block listed packages', 'Zablokuj wskazane pakiety')], ['allowPlusSystem', t('Allow listed and system packages', 'Zezwól wskazanym i systemowym pakietom')]], desired?.mode ?? 'unrestricted')
   controls.packages = field(form, t('Package names, one per line', 'Nazwy pakietów, po jednej w wierszu'), 'textarea', multi(desired?.packages, '\n'))
   buildValue = () => ({mode: controls.mode.value, packages: controls.packages.value.split(/[\r\n,]+/).map(x => x.trim()).filter(Boolean)})
  } else if (definition.type === 'appRestrictions') {
   controls.packageName = field(form, t('Package name', 'Nazwa pakietu'), 'text', desired?.packageName ?? '')
   controls.json = field(form, t('Restrictions JSON object', 'Obiekt ograniczeń JSON'), 'textarea', JSON.stringify(desired?.restrictions ?? {}, null, 2))
   buildValue = () => {
    let restrictions
    try { restrictions = JSON.parse(controls.json.value) } catch { throw new Error(t('Restrictions must be valid JSON.', 'Ograniczenia muszą być poprawnym JSON-em.')) }
    if (!restrictions || Array.isArray(restrictions) || typeof restrictions !== 'object') throw new Error(t('Enter a JSON object.', 'Wprowadź obiekt JSON.'))
    return {packageName: controls.packageName.value.trim(), restrictions}
   }
  } else if (definition.type === 'privateDns') {
   controls.mode = select(form, t('Mode', 'Tryb'), [['opportunistic', t('Opportunistic DNS-over-TLS', 'Oportunistyczny DNS-over-TLS')], ['specified', t('Specified host', 'Wskazany host')]], desired?.mode ?? 'opportunistic')
   controls.host = field(form, t('DNS-over-TLS host', 'Host DNS-over-TLS'), 'text', desired?.host ?? '')
   buildValue = () => controls.mode.value === 'specified' ? {mode: 'specified', host: controls.host.value.trim()} : {mode: 'opportunistic'}
  } else if (definition.type === 'keyPair') {
   controls.action = select(form, t('Action', 'Działanie'), [['generate', t('Generate local EC P-256 key', 'Wygeneruj lokalny klucz EC P-256')], ['remove', t('Remove key', 'Usuń klucz')]], desired?.action ?? 'generate')
   controls.alias = field(form, t('Key alias', 'Alias klucza'), 'text', desired?.alias ?? 'tsm-enterprise-')
   buildValue = () => ({action: controls.action.value, alias: controls.alias.value.trim()})
  } else if (definition.type === 'userManagement') {
   controls.action = select(form, t('Action', 'Działanie'), [['create', t('Create user', 'Utwórz użytkownika')], ['start', t('Start user in background', 'Uruchom użytkownika w tle')], ['stop', t('Stop user', 'Zatrzymaj użytkownika')], ['switch', t('Switch user', 'Przełącz użytkownika')], ['remove', t('Remove user and data', 'Usuń użytkownika i jego dane')]], desired?.action ?? 'create')
   controls.name = field(form, t('User name', 'Nazwa użytkownika'), 'text', desired?.name ?? '')
   controls.serial = field(form, t('User serial number', 'Numer seryjny użytkownika'), 'number', desired?.serial ?? '')
   controls.ephemeral = select(form, t('Ephemeral user', 'Użytkownik tymczasowy'), [['false', t('No', 'Nie')], ['true', t('Yes', 'Tak')]], String(desired?.ephemeral ?? false))
   buildValue = () => controls.action.value === 'create'
    ? {action: 'create', name: controls.name.value.trim(), ephemeral: controls.ephemeral.value === 'true'}
    : {action: controls.action.value, serial: Number(controls.serial.value)}
  } else if (definition.type === 'systemUpdatePolicy') {
   controls.mode = select(form, t('Mode', 'Tryb'), [['automatic', t('Automatic install', 'Instalacja automatyczna')], ['windowed', t('Daily install window', 'Dzienne okno instalacji')], ['postpone', t('Postpone', 'Odrocz')]], desired?.mode ?? 'automatic')
   controls.start = field(form, t('Window start minute (0–1439)', 'Początek okna w minutach (0–1439)'), 'number', desired?.startMinute ?? '120')
   controls.end = field(form, t('Window end minute (0–1439)', 'Koniec okna w minutach (0–1439)'), 'number', desired?.endMinute ?? '240')
   buildValue = () => controls.mode.value === 'windowed' ? {mode: 'windowed', startMinute: Number(controls.start.value), endMinute: Number(controls.end.value)} : {mode: controls.mode.value}
  } else if (definition.type === 'packageList' && definition.id !== 'packagesSuspended') {
   controls.packages = field(form, t('Package names, one per line', 'Nazwy pakietów, po jednej w wierszu'), 'textarea', multi(desired?.packages ?? desired, '\n'))
   buildValue = () => controls.packages.value.split(/[\r\n,]+/).map(x => x.trim()).filter(Boolean)
  } else if (definition.id === 'packagesSuspended') {
   controls.packages = field(form, t('Package names, one per line', 'Nazwy pakietów, po jednej w wierszu'), 'textarea', multi(desired?.packages, '\n'))
   controls.suspended = select(form, t('Suspend', 'Zawieś'), [['true', t('Yes', 'Tak')], ['false', t('No', 'Nie')]], String(desired?.suspended ?? false))
   buildValue = () => ({packages: controls.packages.value.split(/[\r\n,]+/).map(x => x.trim()).filter(Boolean), suspended: controls.suspended.value === 'true'})
  } else if (definition.type === 'permission') {
   controls.packageName = field(form, t('Package name', 'Nazwa pakietu'), 'text', desired?.packageName ?? '')
   controls.permission = field(form, t('Android permission', 'Uprawnienie Androida'), 'text', desired?.permission ?? '')
   controls.grantState = select(form, t('Grant state', 'Stan uprawnienia'), [['grant', t('Grant', 'Nadaj')], ['deny', t('Deny', 'Odmów')], ['default', t('Default', 'Domyślny')]], desired?.grantState ?? 'default')
   buildValue = () => ({packageName: controls.packageName.value.trim(), permission: controls.permission.value.trim(), grantState: controls.grantState.value})
  } else if (definition.type === 'proxy') {
   controls.enabled = select(form, t('Enabled', 'Włączony'), [['false', t('No', 'Nie')], ['true', t('Yes', 'Tak')]], String(desired?.enabled ?? false))
   controls.host = field(form, t('Host', 'Host'), 'text', desired?.host ?? '')
   controls.port = field(form, t('Port', 'Port'), 'number', desired?.port ?? '8080')
   controls.exclusions = field(form, t('Exclusions (comma separated)', 'Wyjątki (po przecinku)'), 'text', desired?.exclusions ?? '')
   buildValue = () => controls.enabled.value === 'true' ? {enabled: true, host: controls.host.value.trim(), port: Number(controls.port.value), exclusions: controls.exclusions.value.trim()} : {enabled: false}
  } else if (definition.type === 'vpn') {
   controls.enabled = select(form, t('Enabled', 'Włączony'), [['false', t('No', 'Nie')], ['true', t('Yes', 'Tak')]], String(desired?.enabled ?? false))
   controls.packageName = field(form, t('VPN package', 'Pakiet VPN'), 'text', desired?.packageName ?? '')
   controls.lockdown = select(form, t('Lockdown', 'Blokada ruchu'), [['false', t('No', 'Nie')], ['true', t('Yes', 'Tak')]], String(desired?.lockdown ?? false))
   controls.allowlist = field(form, t('Exempt packages, one per line', 'Wyjątki, po jednym pakiecie w wierszu'), 'textarea', multi(desired?.allowlist, '\n'))
   buildValue = () => controls.enabled.value === 'true' ? {enabled: true, packageName: controls.packageName.value.trim(), lockdown: controls.lockdown.value === 'true', allowlist: controls.allowlist.value.split(/[\r\n,]+/).map(x => x.trim()).filter(Boolean)} : {enabled: false}
  } else if (definition.type === 'ssidPolicy') {
   controls.mode = select(form, t('Mode', 'Tryb'), [['allow', t('Allow list', 'Lista dozwolonych')], ['deny', t('Block list', 'Lista blokowanych')], ['clear', t('Clear policy', 'Usuń politykę')]], desired?.mode ?? 'allow')
   controls.ssids = field(form, t('SSID names, one per line', 'Nazwy SSID, po jednej w wierszu'), 'textarea', multi(desired?.ssids, '\n'))
   buildValue = () => ({mode: controls.mode.value, ssids: controls.ssids.value.split(/[\r\n]+/).map(x => x.trim()).filter(Boolean)})
  } else if (definition.type === 'restriction') {
   controls.restriction = select(form, t('Restriction', 'Ograniczenie'), restrictions.map(([id, name]) => [id, t(name, name)]), desired?.restriction ?? 'no_config_wifi')
   controls.enabled = select(form, t('Enabled', 'Włączone'), [['true', t('Yes', 'Tak')], ['false', t('No', 'Nie')]], String(desired?.enabled ?? true))
   buildValue = () => ({restriction: controls.restriction.value, enabled: controls.enabled.value === 'true'})
  } else if (definition.type === 'setting') {
   controls.key = select(form, t('Setting', 'Ustawienie'), settingNames.map(x => [x, x]), desired?.key ?? settingNames[0])
   controls.value = field(form, t('Value', 'Wartość'), 'text', desired?.value ?? '')
   buildValue = () => ({key: controls.key.value, value: controls.value.value})
  } else if (definition.type === 'certificate') {
   controls.file = field(form, t('CA certificate (PEM or DER)', 'Certyfikat CA (PEM lub DER)'), 'file')
   controls.file.accept = '.pem,.cer,.crt,application/x-pem-file,application/pkix-cert'
   buildValue = async () => {
    const file = controls.file.files?.[0]
    if (!file || file.size > 65536) throw new Error(t('Select a CA certificate under 64 KB.', 'Wybierz certyfikat CA do 64 KB.'))
    const bytes = new Uint8Array(await file.arrayBuffer())
    let binary = ''
    for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)))
    const text = binary.includes('-----BEGIN CERTIFICATE-----') ? binary.replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s/g, '') : btoa(binary)
    return text
   }
  } else if (definition.type === 'destructive') {
   node(form, 'p', definition.id === 'factoryReset'
    ? t('This erases the entire device and cannot be undone.', 'Ta operacja usuwa wszystkie dane urządzenia i nie można jej cofnąć.')
    : t('This is a destructive or access-affecting operation.', 'To operacja destrukcyjna lub mogąca ograniczyć dostęp.'), 'endpoint-danger')
   buildValue = () => ({acknowledged: true})
  }
  const selected = node(line, 'label', '', 'endpoint-select-policy')
  const include = document.createElement('input'); include.type = 'checkbox'; include.checked = selectedBatch.has(`${device.id}:${definition.id}`)
  selected.append(include, document.createTextNode(t('Include in batch', 'Uwzględnij zbiorczo')))
  include.onchange = () => {
   const key = `${device.id}:${definition.id}`
   if (include.checked) selectedBatch.set(key, {device, definition, buildValue})
   else selectedBatch.delete(key)
  }
  const reportLine = node(line, 'div', '', 'endpoint-policy-status')
  node(reportLine, 'span', t('Desired:', 'Żądane:') + ' ' + policyState(desired))
  node(reportLine, 'span', t('Actual:', 'Rzeczywiste:') + ' ' + policyState(device.inventory?.observed?.[definition.id]))
  node(reportLine, 'span', t('Applied:', 'Zastosowane:') + ' ' + policyState(current?.applied))
  node(reportLine, 'span', t('State:', 'Stan:') + ' ' + (states[current?.status] ?? t('Not set', 'Nieustawione')))
  if (current?.error) node(reportLine, 'span', t('Error:', 'Błąd:') + ' ' + current.error, 'endpoint-error')
  const supported = capabilitySet.has(definition.id)
  if (!supported) node(line, 'small', t('Not supported by this device or Android version.', 'Nieobsługiwane przez urządzenie lub wersję Androida.'), 'endpoint-muted')
  const apply = button(line, t('Apply', 'Zastosuj'), async () => {
   if (!supported || device.revoked) return
   const value = await buildValue()
   const action = value?.action
   const requiresConfirm = definition.destructive || definition.id === 'keyPairManagement' && action === 'remove' ||
    definition.id === 'userManagement' && ['create', 'remove', 'stop', 'switch'].includes(action) ||
    definition.id === 'alwaysOnVpn' && value?.enabled && value?.lockdown ||
    definition.id === 'globalProxy' && value?.enabled ||
    definition.id === 'globalPrivateDnsMode' && value?.mode === 'specified' ||
    definition.id === 'userRestriction' && value?.enabled && ['no_config_wifi', 'no_config_vpn', 'no_config_mobile_networks'].includes(value?.restriction)
   let confirm = false
   if (requiresConfirm) {
    const destructiveText = definition.id === 'factoryReset' || definition.id === 'clearApplicationUserData' || definition.id === 'userManagement' && action === 'remove'
    const warning = definition.id === 'factoryReset' ? t('This permanently erases the whole device.', 'Ta operacja trwale wymazuje całe urządzenie.')
     : definition.id === 'clearApplicationUserData' ? t('This permanently clears the selected app data.', 'Ta operacja trwale czyści dane wybranej aplikacji.')
     : definition.id === 'userManagement' && action === 'remove' ? t('This permanently removes the selected Android user and its data.', 'Ta operacja trwale usuwa wybranego użytkownika Androida i jego dane.')
     : definition.id === 'userManagement' && action === 'create' ? t('This creates a separate Android user and consumes device storage. A system logout control will be enabled.', 'Ta operacja tworzy osobnego użytkownika Androida i zajmuje pamięć. Włączy systemowy przycisk wylogowania.')
     : definition.id === 'userManagement' && action === 'switch' ? t('This changes the foreground user. The system logout control must remain available.', 'Ta operacja przełącza użytkownika na ekranie. Systemowy przycisk wylogowania musi pozostać dostępny.')
     : definition.id === 'reboot' ? t('This restarts the device now.', 'Ta operacja natychmiast uruchamia urządzenie ponownie.')
     : definition.id === 'lockNow' ? t('This locks the device immediately.', 'Ta operacja natychmiast blokuje urządzenie.')
     : t('This can change connectivity, access, or security policy.', 'Ta operacja może zmienić łączność, dostęp lub politykę bezpieczeństwa.')
    if (!window.confirm(warning + ' ' + t('Continue?', 'Kontynuować?'))) return
    const word = definition.id === 'factoryReset' ? 'RESET' : destructiveText ? 'ERASE' : definition.id === 'userManagement' && action === 'switch' ? 'SWITCH' : 'CONFIRM'
    const entered = window.prompt(t('Type ', 'Wpisz ') + word + t(' to confirm.', ', aby potwierdzić.'))
    if (entered !== word) return
    confirm = true
   }
   await api('policy', {device: device.id, policy: definition.id, value, confirm})
   await refresh()
  }, definition.destructive ? 'endpoint-destructive' : '')
  apply.disabled = !supported || device.revoked
 }

 let revision = 0
 function downloadJson(name, value) {
  const blob = new Blob([JSON.stringify(value, null, 2)], {type: 'application/json'})
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a'); link.href = url; link.download = name; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
 }
 function renderInventory(target, detail) {
  target.replaceChildren()
  if (!detail?.categories) { node(target, 'p', t('No detailed inventory has been collected yet.', 'Nie zebrano jeszcze szczegółowego inwentarza.'), 'endpoint-muted'); return }
  node(target, 'p', t('Updated ', 'Zaktualizowano ') + date(detail.capturedAt), 'endpoint-muted')
  for (const [category, rows] of Object.entries(detail.categories)) {
   const group = node(target, 'details', '', 'endpoint-category'); node(group, 'summary', categoryName(category))
   for (const item of Array.isArray(rows) ? rows : []) {
    const text = JSON.stringify(item.value ?? item.reason ?? '')
    if (inventoryQuery && !`${item.id} ${item.source} ${text} ${item.reason ?? ''}`.toLowerCase().includes(inventoryQuery.toLowerCase())) continue
    const row = node(group, 'div', '', 'endpoint-inventory-row')
    node(row, 'strong', item.id + ' · ' + (item.availability === 'available' ? t('Available', 'Dostępne') : t('Unavailable', 'Niedostępne')))
    node(row, 'div', item.availability === 'available' ? JSON.stringify(item.value, null, 2) : (item.reason ?? '—'), 'endpoint-inventory-value')
    node(row, 'small', t('Source: ', 'Źródło: ') + (item.source ?? '—'), 'endpoint-muted')
   }
 }
 }
 async function refresh() {
  const ticket = ++revision
  const panel = await api('list')
  if (signal?.aborted || ticket !== revision) return
  inventory.replaceChildren()
  node(inventory, 'h3', t('Devices', 'Urządzenia'))
   const nav = node(inventory, 'div', '', 'endpoint-tabs')
   for (const [id, label] of [['information', t('Device Information', 'Informacje o urządzeniu')], ['policies', t('Policies', 'Polityki')], ['operations', t('Administrative Operations', 'Operacje administracyjne')]])
    button(nav, label, async () => { activeView = id; await refresh() }, activeView === id ? 'endpoint-tab endpoint-tab-active' : 'endpoint-tab')
   const searchRow = node(inventory, 'div', '', 'row')
   const search = field(searchRow, t('Search device information and policies', 'Szukaj informacji i polityk'), 'search', inventoryQuery)
   search.oninput = () => {
    inventoryQuery = search.value.toLowerCase()
    inventory.querySelectorAll('.endpoint-policy').forEach(item => { item.hidden = !item.textContent.toLowerCase().includes(inventoryQuery) })
    inventory.querySelectorAll('.endpoint-inventory-row').forEach(item => { item.hidden = !item.textContent.toLowerCase().includes(inventoryQuery) })
   }
  if (!panel.devices.length) node(inventory, 'p', t('No registered devices', 'Brak zarejestrowanych urządzeń'))
  for (const device of panel.devices) {
   const info = device.inventory
   const card = node(inventory, 'section', '', 'card endpoint-device')
   node(card, 'h4', info?.name ?? device.id)
   node(card, 'p', (device.revoked ? t('Revoked', 'Unieważnione') : device.online ? 'Online' : 'Offline') +
    ' · ' + t('Last seen ', 'Ostatnie połączenie ') + date(device.seen))
   if (info) node(card, 'p', [info.manufacturer, info.model, 'Android ' + info.android, t('Security patch ', 'Poprawki ') + info.patch,
    'Endpoint Manager ' + info.version, info.apiLevel ? 'API ' + info.apiLevel : ''].filter(Boolean).join(' · '))
   const capabilities = Array.isArray(info?.capabilities) ? info.capabilities : []
   if (info) node(card, 'p', 'Device Owner · ' + yesNo(info.owner) + ' | Device Admin · ' + yesNo(info.admin) +
    ' | ' + t('Screen capture disabled', 'Przechwytywanie ekranu zablokowane') + ' · ' + yesNo(info.screenCaptureDisabled))
    const capabilitySet = new Set(capabilities)
   const policyDefs = panel.policies ?? []
    const infoView = node(card, 'div', '', 'endpoint-view endpoint-view-information')
    const policyView = node(card, 'div', '', 'endpoint-view endpoint-view-policies')
    const operationsView = node(card, 'div', '', 'endpoint-view endpoint-view-operations')
    infoView.hidden = activeView !== 'information'; policyView.hidden = activeView !== 'policies'; operationsView.hidden = activeView !== 'operations'
    const batchBar = node(policyView, 'div', '', 'row endpoint-batch')
    const selectedForDevice = () => [...selectedBatch.values()].filter(item => item.device.id === device.id)
    button(batchBar, t('Preview and apply selected', 'Podgląd i zastosuj wybrane'), async () => {
     const chosen = selectedForDevice()
     if (!chosen.length) throw new Error(t('Select at least one policy.', 'Wybierz co najmniej jedną politykę.'))
     const operations = []
     for (const item of chosen) operations.push({policy: item.definition.id, value: await item.buildValue(), confirm: false})
     operations.forEach(op => { op.confirm = requiresOperationConfirm(chosen.find(item => item.definition.id === op.policy)?.definition, op.value) })
     const validation = await api('validate-batch', {device: device.id, operations})
     const preview = operations.map(op => `${labelName(op.policy)}: ${JSON.stringify(op.value)}`).join('\n')
     if (!validation.valid) throw new Error(t('Policy conflicts: ', 'Konflikty polityk: ') + (validation.conflicts ?? []).join(' '))
     if (!window.confirm(t('Review these changes before applying:\n', 'Sprawdź zmiany przed zastosowaniem:\n') + preview)) return
     if (!window.confirm(t('Apply this batch to the device?', 'Zastosować ten pakiet zmian na urządzeniu?'))) return
     for (const op of operations) {
      if (op.confirm && !window.confirm(t('Confirm sensitive policy ', 'Potwierdź wrażliwą politykę ') + labelName(op.policy) + '?')) return
      if (op.policy === 'factoryReset' && window.prompt(t('Type RESET to confirm factory reset.', 'Wpisz RESET, aby potwierdzić reset fabryczny.')) !== 'RESET') return
     }
     await api('batch', {device: device.id, operations})
     selectedForDevice().forEach(item => selectedBatch.delete(`${device.id}:${item.definition.id}`))
     await refresh()
    })
    button(batchBar, t('Export policy JSON', 'Eksportuj polityki JSON'), async () => {
     const policies = Object.entries(info?.policies ?? {}).map(([id, state]) => ({id, value: state.desired}))
     downloadJson(`endpoint-${device.id}-policies.json`, {schemaVersion: 1, policies})
    })
    const importInput = document.createElement('input'); importInput.type = 'file'; importInput.accept = 'application/json,.json'; importInput.hidden = true
    batchBar.append(importInput)
    button(batchBar, t('Import policy JSON', 'Importuj polityki JSON'), () => importInput.click())
    importInput.onchange = async () => {
      try {
     const file = importInput.files?.[0]; if (!file) return
     if (file.size > 262144) throw new Error(t('Configuration file is too large.', 'Plik konfiguracji jest za duży.'))
     const config = JSON.parse(await file.text())
     if (config?.schemaVersion !== 1 || !Array.isArray(config.policies) || config.policies.length < 1 || config.policies.length > 50 ||
         config.policies.some(item => typeof item?.id !== 'string' || !Object.hasOwn(item, 'value'))) throw new Error(t('Invalid policy configuration schema.', 'Nieprawidłowy schemat konfiguracji polityk.'))
     const operations = config.policies.map(item => ({policy: item.id, value: item.value,
      confirm: requiresOperationConfirm((panel.policies ?? []).find(p => p.id === item.id), item.value)}))
     const validation = await api('validate-batch', {device: device.id, operations})
     if (!validation.valid) throw new Error(t('Configuration has conflicts: ', 'Konfiguracja zawiera konflikty: ') + (validation.conflicts ?? []).join(' '))
     if (!window.confirm(t('Import and apply ', 'Zaimportować i zastosować ') + operations.length + t(' policies?', ' polityk?'))) return
     if (operations.some(op => op.confirm) && !window.confirm(t('This import contains sensitive operations. Confirm their execution?', 'Import zawiera wrażliwe operacje. Potwierdzasz ich wykonanie?'))) return
     if (operations.some(op => op.policy === 'factoryReset') && window.prompt(t('Type RESET to confirm factory reset.', 'Wpisz RESET, aby potwierdzić reset fabryczny.')) !== 'RESET') return
     await api('batch', {device: device.id, operations}); await refresh()
      } catch (error) { if (error.name !== 'AbortError') report(error.message) }
    }
    const profileName = field(batchBar, t('Profile name', 'Nazwa profilu'), 'text', '')
    button(batchBar, t('Save profile', 'Zapisz profil'), async () => {
     const name = profileName.value.trim(); if (!name) throw new Error(t('Enter a profile name.', 'Podaj nazwę profilu.'))
     const profiles = JSON.parse(localStorage.getItem('endpoint-policy-profiles-v1') ?? '{}')
     profiles[name] = Object.entries(info?.policies ?? {}).map(([id, state]) => ({id, value: state.desired}))
     localStorage.setItem('endpoint-policy-profiles-v1', JSON.stringify(profiles))
     downloadJson(`endpoint-profile-${name}.json`, {schemaVersion: 1, policies: profiles[name]})
    })
    button(batchBar, t('Apply saved profile', 'Zastosuj zapisany profil'), async () => {
     const profiles = JSON.parse(localStorage.getItem('endpoint-policy-profiles-v1') ?? '{}')
     const names = Object.keys(profiles)
     if (!names.length) throw new Error(t('No saved profiles.', 'Brak zapisanych profili.'))
     const name = window.prompt(t('Saved profiles: ', 'Zapisane profile: ') + names.join(', '), names[0])
     if (!name || !Array.isArray(profiles[name])) return
     const operations = profiles[name].map(item => ({policy: item.id, value: item.value,
      confirm: requiresOperationConfirm((panel.policies ?? []).find(p => p.id === item.id), item.value)}))
     const validation = await api('validate-batch', {device: device.id, operations})
     if (!validation.valid) throw new Error((validation.conflicts ?? []).join(' '))
     if (!window.confirm(t('Apply profile ', 'Zastosować profil ') + name + '?')) return
     if (operations.some(op => op.confirm) && !window.confirm(t('Confirm sensitive operations in this profile?', 'Potwierdzasz wrażliwe operacje z tego profilu?'))) return
     if (operations.some(op => op.policy === 'factoryReset') && window.prompt(t('Type RESET to confirm factory reset.', 'Wpisz RESET, aby potwierdzić reset fabryczny.')) !== 'RESET') return
     await api('batch', {device: device.id, operations}); await refresh()
    })
    const detailControls = node(infoView, 'div', '', 'row')
    const detailPane = node(infoView, 'div', '', 'endpoint-inventory-detail')
    let detail = null
    const detailInfo = node(infoView, 'p', t('Detailed inventory is collected only when requested.', 'Szczegółowy inwentarz jest zbierany wyłącznie na żądanie.'), 'endpoint-muted')
    button(detailControls, t('View cached inventory', 'Pokaż zapisany inwentarz'), async () => {
     const result = await api('inventory', {device: device.id}); detail = result.inventory
     detailInfo.textContent = t('Updated ', 'Zaktualizowano ') + date(result.updated) + (result.requested ? ' · ' + t('Refresh queued', 'Odświeżenie oczekuje') : '')
     renderInventory(detailPane, detail)
    })
    button(detailControls, t('Refresh inventory', 'Odśwież inwentarz'), async () => {
     await api('inventory-refresh', {device: device.id})
     detailInfo.textContent = t('Refresh requested; the device will send it on its next sync.', 'Zażądano odświeżenia; urządzenie prześle dane przy następnej synchronizacji.')
    })
    button(detailControls, t('Export JSON', 'Eksportuj JSON'), async () => {
     const result = detail ? {inventory: detail} : await api('inventory', {device: device.id})
     if (!result.inventory) throw new Error(t('No inventory is available to export.', 'Brak inwentarza do eksportu.'))
     downloadJson(`endpoint-${device.id}-inventory.json`, result.inventory)
    })
    const availableGroup = node(infoView, 'details', '', 'endpoint-category'); node(availableGroup, 'summary', t('Management state and capabilities', 'Stan zarządzania i możliwości'))
    node(availableGroup, 'p', [t('Owner', 'Właściciel urządzenia') + ': ' + yesNo(info?.owner), t('Administrator', 'Administrator') + ': ' + yesNo(info?.admin), t('Available policies', 'Dostępne polityki') + ': ' + capabilities.join(', ')].join('\n'))
    for (const category of categories.filter(x => x !== 'Device Information')) {
     const group = node(policyView, 'details', '', 'endpoint-category')
     if (category === 'Security') group.open = true
     node(group, 'summary', categoryName(category))
     if (category === 'Users') {
      const users = Array.isArray(info?.users) ? info.users : []
      node(group, 'p', users.length ? users.map(user => `${user.name} · #${user.serial} · ${user.foreground ? t('foreground', 'na pierwszym planie') : user.running ? t('running', 'uruchomiony') : t('stopped', 'zatrzymany')} · ${user.unlocked ? t('unlocked', 'odblokowany') : t('locked', 'zablokowany')}${user.ephemeral ? ' · ' + t('ephemeral', 'tymczasowy') : ''}`).join('\n') : t('No secondary users reported.', 'Brak zgłoszonych użytkowników dodatkowych.'), 'endpoint-users')
     }
     const definitions = policyDefs.filter(p => p.category === category)
     for (const definition of definitions) {
      if (inventoryQuery && !`${definition.id} ${labelName(definition.id)} ${category}`.toLowerCase().includes(inventoryQuery.toLowerCase())) continue
      policyForm(group, device, definition, capabilitySet)
     }
    }
    const actionRow = node(operationsView, 'div', '', 'row')
   if (!device.revoked) button(actionRow, t('Revoke access', 'Unieważnij dostęp'), async () => {
    if (!window.confirm(t('Revoke this certificate and stop device access?', 'Unieważnić certyfikat i odciąć urządzenie?'))) return
    await api('revoke', {device: device.id})
    await refresh()
   })
   button(actionRow, t('Remove device', 'Usuń urządzenie'), async () => {
    if (!window.confirm(t('This revokes the certificate, cancels pending commands and removes the device from active inventory. Continue?',
     'Operacja unieważni certyfikat, anuluje oczekujące polecenia i usunie urządzenie z aktywnego inwentarza. Kontynuować?'))) return
    if (window.prompt(t('Type REMOVE to confirm.', 'Wpisz REMOVE, aby potwierdzić usunięcie.')) !== 'REMOVE') return
    await api('remove', {device: device.id})
    await refresh()
   }, 'endpoint-destructive')
   const queue = node(operationsView, 'details')
   node(queue, 'summary', t('Commands and results', 'Polecenia i wyniki'))
   const commands = (device.commands ?? []).slice().reverse()
   for (const command of commands) {
    const row = node(queue, 'div', '', 'endpoint-command-row')
    node(row, 'span', [date(command.issued), labelName(command.policy ?? 'screenCaptureDisabled'),
     stateValue(command.value), states[command.result] ?? command.result, command.id].join(' · '))
    const previous = commands.find(item => item.policy === command.policy && item.issued < command.issued && item.result === 'applied')
    if (previous && command.result === 'applied' && activeView === 'operations') button(row, t('Reapply previous value', 'Przywróć poprzednią wartość'), async () => {
     const definition = (panel.policies ?? []).find(p => p.id === previous.policy)
     const confirm = requiresOperationConfirm(definition, previous.value)
     if (!window.confirm(t('Reapply the earlier recorded value?', 'Przywrócić wcześniej zastosowaną wartość?'))) return
     if (confirm && !window.confirm(t('Confirm this sensitive rollback?', 'Potwierdź to wrażliwe cofnięcie.'))) return
     await api('policy', {device: device.id, policy: previous.policy, value: previous.value, confirm})
     await refresh()
    })
   }
   }
   const audit = node(inventory, 'details')
   audit.hidden = activeView !== 'operations'
  node(audit, 'summary', t('Operation history', 'Historia operacji'))
  for (const item of panel.history ?? []) node(audit, 'div', [date(item.time), item.actor, item.operation, item.device].filter(Boolean).join(' · '))
 }
 refresh().catch(error => { if (error.name !== 'AbortError') report(error.message) })
}
