# Fides App Update: Device Access Features

> **Draft for the project update report.** Replace each screenshot placeholder with your own image after running the app on a phone. Avoid including private file names, email addresses, or precise home locations in screenshots.

## 1. Update overview

This update adds device access features to Fides, a lab and equipment support app. Users can retrieve their current location for a lab check-in, choose a lab document from their device, open the camera to view a lab area or piece of equipment, and receive haptic feedback when confirming a check-in.

### Features at a glance

| Feature | Expo library | Where to find it in the app |
| --- | --- | --- |
| Campus location | `expo-location` | Home → **Lokasi Kampus** |
| Haptic check-in feedback | `expo-haptics` | Home → **Konfirmasi Check-in** |
| Document access | `expo-document-picker` | Home → **Pilih Dokumen Lab** |
| Camera preview and camera flip | `expo-camera` | Home → **Kamera Lab** |

## 2. How to open the features

1. Start the project with `npx expo start --go` and open it in Expo Go.
2. Sign in and wait for the **Home** screen.
3. Scroll down past the search box and existing **Secure Token Storage** card.
4. Tap the feature card you want to demonstrate.

> If a feature card does not appear, restart Metro with `npx expo start --go -c`, then reopen the project in Expo Go.

## 3. Feature details and screenshot plan

### 3.1 Campus location

**Purpose:** Read the phone's current position to help identify where a lab check-in takes place.

**User flow:** Tap **Lokasi Kampus** → tap **Ambil Lokasi Saat Ini** → allow foreground location access → the app gets the current position and displays latitude, longitude, and accuracy. If the user denies permission or the location request fails, the app displays an explanatory message.

**Source file:** `src/app/location.tsx`

**Suggested screenshots:**

- **Source code:** Insert a screenshot of `src/app/location.tsx` showing the `getCampusLocation` function, permission check, `Location.getCurrentPositionAsync`, and the conditional location result UI.
- **In the app:** Insert a phone screenshot of the **Lokasi Kampus** screen after a successful location request, with latitude, longitude, and accuracy visible. Optionally add a separate screenshot showing the denied-permission message.

`[Insert source-code screenshot: src/app/location.tsx — permission and current-position flow]`

`[Insert in-app screenshot: Home → Lokasi Kampus — location result]`

### 3.2 Haptic check-in confirmation

**Purpose:** Give the user tactile feedback when confirming a lab check-in.

**User flow:** Tap **Konfirmasi Check-in** on Home → tap the screen's **Konfirmasi Check-in** button → the app requests success haptic feedback and updates the confirmation message. If haptic feedback is unavailable, the app displays a fallback message.

**Source file:** `src/app/haptics.tsx`

**Suggested screenshots:**

- **Source code:** Insert a screenshot of `src/app/haptics.tsx` showing `confirmCheckIn`, the `Haptics.notificationAsync` call, and the success/fallback state messages.
- **In the app:** Insert a phone screenshot of the **Konfirmasi Check-in** screen after tapping its button. The physical vibration itself cannot be shown in a screenshot, so describe it in the caption.

`[Insert source-code screenshot: src/app/haptics.tsx — check-in feedback]`

`[Insert in-app screenshot: Home → Konfirmasi Check-in — confirmation message]`

### 3.3 Lab document picker

**Purpose:** Let users select a lab guide or practical-work document already available through their phone's document provider.

**User flow:** Tap **Pilih Dokumen Lab** → tap **Pilih Dokumen** → select a document in the system picker → the app stores the first selected asset in state and displays its name, size, MIME type, and URI. Canceling the picker or encountering an error displays a message.

**Source file:** `src/app/documents.tsx`

**Suggested screenshots:**

- **Source code:** Insert a screenshot of `src/app/documents.tsx` showing the `getDocumentAsync` call, `result.canceled` handling, selected asset state, and file detail UI.
- **In the app:** Insert a phone screenshot of **Dokumen Lab** after selecting a sample document, with the file details visible. You may also include the system picker screen, but do not show personal or confidential documents.

`[Insert source-code screenshot: src/app/documents.tsx — picker result and file details]`

`[Insert in-app screenshot: Home → Pilih Dokumen Lab — selected document details]`

### 3.4 Lab camera

**Purpose:** Show the lab area or equipment through the phone camera.

**User flow:** Tap **Kamera Lab** → the app checks camera permission → grant permission to see the preview → tap **Balik Kamera** to switch between front and rear cameras. If permission is denied or the camera fails to start, the app shows a message.

**Source file:** `src/app/camera.tsx`

**Suggested screenshots:**

- **Source code:** Insert a screenshot of `src/app/camera.tsx` showing `useCameraPermissions`, the loading and permission states, `CameraView`, and the `facing` toggle.
- **In the app:** Insert a phone screenshot of the camera preview with the **Balik Kamera** button visible. Add a second screenshot if you want to show the front-camera preview as well.

`[Insert source-code screenshot: src/app/camera.tsx — permissions, preview, and camera flip]`

`[Insert in-app screenshot: Home → Kamera Lab — camera preview and flip button]`

## 4. Files changed

| File | Update |
| --- | --- |
| `src/app/location.tsx` | Added foreground location permission handling and current-position display. |
| `src/app/haptics.tsx` | Added haptic check-in confirmation and fallback feedback. |
| `src/app/documents.tsx` | Added document selection and selected file details. |
| `src/app/camera.tsx` | Added camera permission handling, preview, and front/back toggle. |
| `src/app/home.tsx` | Added Home cards that open the four device-access screens. |
| `src/app/_layout.tsx` | Registered the new Expo Router screens. |
| `package.json` | Added the Expo location, haptics, document-picker, and camera packages. |

## 5. Suggested phone test checklist

- Open each feature from its Home card.
- Location: allow access and verify the displayed result; test denial and retry behavior.
- Haptics: tap confirmation and note whether the phone vibrates; device settings may affect vibration.
- Documents: select a file, verify its details, then open the picker again and cancel.
- Camera: grant access, confirm the preview appears, and flip between front and rear cameras; also test denial if practical.

## 6. Figure caption templates

- **Figure 1.** Location permission and current-position handling in `src/app/location.tsx`.
- **Figure 2.** Current location and accuracy displayed in the Fides app.
- **Figure 3.** Haptic feedback call and check-in confirmation state in `src/app/haptics.tsx`.
- **Figure 4.** Check-in confirmation screen in the Fides app.
- **Figure 5.** Document picker handling and selected file details in `src/app/documents.tsx`.
- **Figure 6.** Selected lab document details displayed in the Fides app.
- **Figure 7.** Camera permission handling and camera flip logic in `src/app/camera.tsx`.
- **Figure 8.** Camera preview and flip control in the Fides app.
