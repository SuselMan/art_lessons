import type { Message, PluralForms } from './types'

// English is the source of truth for the key set (#208): `TranslationKey` is
// derived from this object, and every other locale is typed as `Dictionary`,
// so a key added here fails `npm run typecheck` in ru.ts until it's
// translated — a missing translation is a build error, not a string that
// quietly ships in the wrong language.
//
// Keys are flat and namespaced by where they're used (`room.`, `layers.`,
// `lessons.`, …) rather than nested objects: a flat map keeps lookup, the
// derived key union, and the per-locale completeness check all trivial.
//
// Deliberately NOT in here: the dev-only surfaces (feature-flag list, grain
// variant selectors, the pencil-sound tuning panel, the debug overlays).
// Those are internal instruments that change constantly and are only ever
// read by whoever is developing the thing they measure.
export const en = {
  'legal.navigation': 'Legal',
  'legal.privacy': 'Privacy and cookies',
  'legal.terms': 'Terms of use',
  "gallery.lastDrawing": "Keep at least one drawing brush in the room.",
  "gallery.inRoom": "In this room: {n}",
  "gallery.title": "Brush gallery",
  'gallery.deleteUpload': 'Delete upload',
  'gallery.credit': 'Brush credits and license',
  'gallery.adapted': 'Converted from the original brush for Grafetto.',
  'gallery.source': 'Original brush set',
  "gallery.library": "Library",
  "gallery.favorites": "Favorites",
  "gallery.uploads": "My uploads",
  "gallery.search": "Search brushes",
  "gallery.role": "Purpose",
  "gallery.category": "Category",
  "gallery.all": "All",
  "gallery.drawing": "Drawing",
  "gallery.eraser": "Erasers",
  "gallery.smudge": "Blending",
  "gallery.upload": "Upload brushes",
  "gallery.formats": "Krita: .kpp, .bundle · Grafetto: .grafetto-brushes.json",
  "gallery.loading": "Loading brushes…",
  "gallery.count": "Brushes: {n}",
  "gallery.empty": "No brushes in the library yet.",
  "gallery.emptySearch": "No brushes match. Try changing the search or filters.",
  "gallery.emptyFavorites": "No favorites yet. Tap the star next to a brush to add it.",
  "gallery.emptyUploads": "No uploaded brushes yet.",
  "gallery.emptyRoom": "No brushes added to this room yet.",
  "gallery.favorite": "Favorite",
  "gallery.add": "Add",
  "gallery.added": "Added",
  "gallery.remove": "Remove",
  "gallery.previous": "Previous",
  "gallery.next": "Next",
  "gallery.more": "More brushes",
  "gallery.loadFailed": "Could not load brushes. Try again.",
  "gallery.actionFailed": "Could not save changes. Try again.",
  "gallery.category.watercolor": "Watercolor",
  "gallery.category.spray": "Airbrushing",
  "gallery.category.paint": "Paint",
  "gallery.category.pencil": "Pencils",
  "gallery.category.ink": "Ink",
  "gallery.category.texture": "Textures",
  "gallery.category.charcoal": "Charcoal",

  "canvasGradient.title": "Brush gradient",
  "canvasGradient.default": "Foreground to transparent",
  "canvasGradient.choose": "Choose GGR or SVG",
  "canvasGradient.reset": "Use default gradient",
  "canvasGradient.background": "Background color",
  "canvasGradient.error": "Could not load the brush gradient.",
  "canvasPattern.title": "Fill pattern",
  "canvasPattern.none": "No pattern selected — this brush will not paint",
  "canvasPattern.choose": "Choose PNG",
  "canvasPattern.remove": "Remove pattern",
  "canvasPattern.hint": "Up to 512 × 512 pixels and 4 MiB. Repeats at its original size.",
  "canvasPattern.invalidPng": "Choose a PNG up to 512 × 512 pixels and 4 MiB.",
  "canvasPattern.roomRequired": "Open a drawing before choosing a pattern.",
  "canvasPattern.loadFailed": "Could not load the pattern. Try another PNG.",

  // ── shared vocabulary ──────────────────────────────────────────────────
  'brush.cloneSource': 'Set clone source: tap the canvas',
  'common.resetDefaults': 'Reset to defaults',
  'common.moreInfo': 'More information',
  'access.resetConfirm': 'Confirm reset: anyone with the link, without a password',
  'common.close': 'Close',
  'voice.enable': 'Enable voice chat',
  'voice.title': 'Voice chat',
  'voice.sound': 'Sound',
  'voice.soundSettings': 'Sound settings',
  'voice.microphone': 'Microphone',
  'voice.output': 'Output device',
  'voice.defaultDevice': 'System default',
  'voice.deviceNumber': 'Device {n}',
  'voice.join': 'Join voice',
  'voice.joining': 'Connecting…',
  'voice.leave': 'Leave voice',
  'voice.mute': 'Mute microphone',
  'voice.unmute': 'Enable microphone',
  'voice.playback': 'Enable audio playback',
  'voice.error': 'Voice connection or audio device unavailable. Try again.',
  'voice.connected': 'In voice',
  'voice.speaking': 'Speaking',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.create': 'Create',
  'common.rename': 'Rename',
  'common.delete': 'Delete',
  'tool.brushGroup.imported': 'Imported',
  'brushLibrary.approximation': 'Imported approximation — compatibility notes',
  'brushLibrary.title': 'Brush library',
  'brushLibrary.import': 'Import brushes',
  'brushLibrary.importHint': 'ABR, Procreate, Krita KPP/Bundle or a Grafetto brush bundle. Imported brushes become available in this project.',
  'brushLibrary.uploading': 'Uploading',
  'brushLibrary.converting': 'Reading brush settings…',
  'brushLibrary.imported': 'Imported brushes: {n}',
  'brushLibrary.skipped': 'Skipped brushes: {n}',
  'brushLibrary.tooLarge': 'Choose a file smaller than 512 MB.',
  'brushLibrary.importFailed': 'Could not import this file. Check the format, size and connection, then try again.',
  'brushLibrary.downloadingSelected': 'Downloading brush… {percent}%',
  'brushLibrary.preparingSelected': 'Preparing brush…',
  'brushLibrary.error': 'Could not load the brush resources. Check your connection and try again.',
  'common.retry': 'Retry',
  // (#48) The service worker found a newer deploy. Deliberately an offer and
  // not an automatic reload: a teacher mid-lesson can have unsent operations
  // in the queue (#313 guards the same thing with beforeunload), and losing
  // them to a background refresh would be the app breaking its own promise.
  'update.available': 'A new version is available',
  'update.applying': 'Applying update…',
  'update.failed': 'Could not apply the update. Try again.',
  'update.reload': 'Update',
  // (#343) Was `room.dismiss` — moved into the shared vocabulary when the
  // notification strip became one component used on every page, not just in
  // the room.
  'common.dismiss': 'Dismiss',
  'common.loading': 'Loading…',
  'common.working': 'Working…',
  'common.moveTo': 'Move to...',
  'common.moreActions': 'More actions',
  'common.continue': 'Continue',
  'common.ok': 'OK',
  'common.done': 'Done',

  // ── dialogs (#310) ─────────────────────────────────────────────────────
  // Accessible names for a confirm/notice opened without a visible title —
  // a screen reader still has to announce what kind of dialog appeared.
  'dialog.confirmLabel': 'Confirm',
  'dialog.noticeLabel': 'Notice',

  // ── account navigation ─────────────────────────────────────────────────
  'nav.logIn': 'Log in',
  'nav.help': 'Help',
  'nav.myLessons': 'My Projects',
  'nav.logOut': 'Log out',
  'nav.settings': 'Settings',

  // ── auth page (#316: one-time code, no password) ───────────────────────
  'auth.title': 'Sign in',
  'auth.subtitle': "Enter your email and we'll send a one-time code. No password to remember.",
  'auth.email': 'Email',
  'auth.emailPlaceholder': 'you@example.com',
  'auth.sendCode': 'Send code',
  'auth.codeSent': 'We sent a code to {email}',
  // (#353) The length hint lives in the label, not in a placeholder: the
  // placeholder had to be smaller than the field's own display-size digits,
  // and a smaller glyph on the same baseline sits visibly below the box's
  // optical centre. One place to read, nothing to misalign.
  'auth.code': 'Code from the email — 6 digits',
  'auth.confirmation': 'The email shows {phrase}',
  'auth.confirmationHint': "If it shows something else, that email isn't for this page — don't enter it.",
  'auth.signIn': 'Sign in',
  'auth.resend': 'Send a new code',
  'auth.resendIn': 'You can ask for a new code in {seconds} s',
  'auth.changeEmail': 'Use a different address',
  'auth.error.emailRequired': 'Email is required',
  'auth.error.codeRequired': 'Enter the code from the email',
  'auth.error.invalidEmail': 'Enter a valid email address',
  'auth.error.invalidCode': 'Wrong code — check the email and try again',
  'auth.error.codeExpired': 'That code has expired — ask for a new one',
  'auth.error.attemptsExhausted': 'Too many wrong tries — ask for a new code',
  'auth.error.wrongBrowser': 'This code was requested in a different browser — ask for a new one here',
  'auth.error.rateLimited': 'Too many attempts — wait a few minutes and try again',
  'auth.error.codeCooldown': 'A code was just sent — wait {seconds} s before asking again',
  'auth.error.emailFailed': "We couldn't send the email — try again in a minute",
  'auth.error.requestFailed': 'Could not send the code — try again',
  'auth.error.verifyFailed': 'Could not sign in — try again',

  // ── app settings page ──────────────────────────────────────────────────
  'settingsPage.title': 'Settings',
  'settingsPage.language': 'Language',
  'settingsPage.languageHint': 'Detected from your browser at first visit. Saved in this browser only.',
  'settingsPage.handedness': 'Drawing hand',
  'settingsPage.rightHanded': 'Right-handed',
  'settingsPage.leftHanded': 'Left-handed',
  'settingsPage.handednessHint': 'Swaps the tool and side panels. Saved in this browser.',
  'settingsPage.theme': 'Appearance',
  'settingsPage.themeDark': 'Dark',
  'settingsPage.themeLight': 'Light (higher contrast)',
  'settingsPage.themeHint': 'Light is the more legible of the two — stronger text and clearly drawn edges. Taken from your system at first visit. Saved in this browser only.',
  'settingsPage.deviceType': 'Interface',
  'settingsPage.deviceTablet': 'Tablet',
  'settingsPage.deviceDesktop': 'Computer',
  'settingsPage.deviceTypeHint': 'Tablet is laid out for a finger and a stylus, computer for a mouse, a keyboard and a graphics tablet. Detected from your device at first visit — each of your devices keeps its own.',
  'settingsPage.compact': 'Phone layout',
  'settingsPage.compactAuto': 'Follow screen size',
  'settingsPage.compactOn': 'Always',
  'settingsPage.compactOff': 'Never',
  'settingsPage.compactHint': 'On a small screen the editor shows notes and the annotation pen instead of the drawing tools, and one finger draws while two move the canvas. Drawing itself stays on the tablet and the computer.',
  'settingsPage.version': 'Version',
  'settingsPage.versionHint': 'Quote this when reporting a problem — it says exactly which build this device is running.',
  'settingsPage.versionCheck': 'Check for updates',
  'settingsPage.versionChecking': 'Checking…',
  'settingsPage.versionCurrent': 'This is the latest version',

  // ── create project ─────────────────────────────────────────────────────
  'create.heading': 'New project',
  'create.roomName': 'Project name (optional)',
  'create.wrongAuthor': 'Sign in to the original account to sync. Your work is still on this device.',
  'create.offline': 'This project will be saved on this device. Keep it open or reopen it when you’re online to sync it.',
  'create.savedRooms': 'On this device',
  'create.needsNetwork': 'First open the app online. Passwords and invitations also require a connection.',
  'create.accessOffline': 'Passwords and invitations need a connection. You can restrict access once the project has synced.',
  'create.storageFailed': 'Could not save this room on your device. Check your available storage.',
  'create.untitled': 'Untitled',
  'create.paperSection': 'Paper texture — fixed after creation',
  'create.paperColor': 'Paper color',
  'create.useDefaultColor': 'Use default',
  'create.canvasSize': 'Canvas size',
  'create.size.square': 'Square',
  'create.size.custom': 'Custom',
  'create.size.infinite': 'Infinite',
  'create.size.infiniteBrushes': 'Only standard brushes are available. Watercolor is unavailable.',
  'create.size.standardBrushes': 'Standard brushes',
  'create.rotateToLandscape': 'Rotate to landscape',
  'create.rotateToPortrait': 'Rotate to portrait',
  'create.width': 'Width',
  'create.height': 'Height',
  'create.access': 'Access',
  // (#232) A password is its own gate, applying in either access mode — see
  // the accessMode comment in schema.prisma for why the two are separate.
  'create.requirePassword': 'Also ask for a password',
  'create.invitesPlaceholder': 'One email address per line',
  'create.invitesHint':
    'Invitations work once the person signs in with that address. You can add or remove people later under Access.',
  'create.roomPassword': 'Project password',
  'create.submit': 'Create project',
  // (#351) The room is created locally and instantly; what this waits on is
  // the editor's own code chunk loading. "Opening" describes what the person
  // is waiting for, which "Creating…" would not.
  'create.submitting': 'Opening…',
  'create.error.customSize': 'Custom size must be between 100 and 4096 pixels',
  'create.error.invalidInvite': "“{email}” doesn't look like an email address",
  // (#570) Refused before an id is minted — see CreateRoom's handleSubmit.
  'create.error.noWebgl': "Drawing won't work in this browser: it can't use WebGL. Restart the browser and try again, or open Grafetto in another one.",

  // (#548) The form is three tabs, not one column: paper and size are the
  // decision people actually came to make, and access and the toolset are two
  // separate ones that used to stretch the page past what it could hold.
  'create.tab.general': 'Project',
  'create.tab.access': 'Access',
  'create.tab.tools': 'Tools',
  // Summary rows on the first tab. A tab nobody opens is a setting nobody
  // knows exists, so the first tab keeps saying what the other two currently
  // hold — and each row is the way in.
  'create.summary.password.on': 'with a password',
  'create.summary.password.off': 'no password',
  'create.summary.invites': 'invited: {n}',
  'create.summary.toolsAll': 'all tools',
  'create.summary.tools': '{n} of {total} tools',

  // ── paper picker vocabulary ────────────────────────────────────────────
  // Two axes (how much tooth × what the fibre looks like) plus `flat`, the
  // end stop of the tooth axis. The `.grain` forms are the lowercase noun
  // phrase used mid-sentence in the texture modal's title, which Russian
  // can't build by lowercasing the standalone label the way English can.
  'paper.coarseness.coarse': 'Coarse',
  'paper.coarseness.coarse.desc': 'Strong tooth',
  'paper.coarseness.medium': 'Medium',
  'paper.coarseness.medium.desc': 'Moderate tooth',
  'paper.coarseness.fine': 'Fine',
  'paper.coarseness.fine.desc': 'Barely any tooth',
  'paper.coarseness.flat': 'Flat',
  'paper.coarseness.flat.desc': 'No tooth at all',
  // (#346) The card can't show this paper. Worth saying rather than showing a
  // plausible-looking swatch: a flat fill is what `flat` really looks like,
  // and the texture is the one choice a project can never change later.
  'paper.previewUnavailable': "Preview didn't load",

  // ── my projects ────────────────────────────────────────────────────────
  'lessons.root': 'My Projects',
  'lessons.searchPlaceholder': 'Search projects…',
  'lessons.searchLabel': 'Search projects',
  'lessons.newRoom': 'New project',
  'lessons.newFolder': 'New folder',
  'lessons.viewLabel': 'View',
  'lessons.viewGrid': 'Tiles',
  'lessons.viewList': 'List',
  'lessons.folderNamePlaceholder': 'Folder name',
  'lessons.breadcrumbLabel': 'Folder path',
  'lessons.searching': 'Searching…',
  'lessons.noMatches': 'No projects match "{query}".',
  'lessons.empty': "You don't have any projects yet.",
  'lessons.folderEmpty': 'This folder is empty.',
  'lessons.preparingRoom': 'Preparing room',
  // The offline list: this device's own projects, shown when there is no
  // server to ask.
  'lessons.offlineBanner': 'No connection — showing the projects saved on this device',
  'lessons.offlineUnavailable': 'Unavailable without internet',
  'lessons.offlinePending': 'Waiting to sync',
  'lessons.offlineEmpty': 'No projects are saved on this device yet.',
  'lessons.offlineCreate': 'New project',
  'lessons.offlineSearch': 'Offline',
  'lessons.forkAndOpen': 'Make a copy and open',
  'lessons.fork': 'Make a copy',
  // The copy lands next to the original, so it needs a name that tells the
  // two apart at a glance in a list of twenty (#317).
  'lessons.forkedName': '{name} — copy',
  // (#222) Closed for editing — how a lesson rests once it has been handed
  // out as homework, and what keeps a template from drifting.
  'lessons.close': 'Close for editing',
  'lessons.reopen': 'Reopen for editing',
  'lessons.closedBadge': 'Closed',
  'lessons.leaveRoom': 'Leave project',

  // (#228, release track §6) Access control — who may enter one project. The
  // same strings serve the panel wherever it is mounted: the lesson list's ⋮
  // (#229) and the project's own settings (#230).
  'access.title': 'Access',
  'access.projectLink': 'Project link',
  'access.copyLink': 'Copy link',
  'access.addPassword': 'Add password',
  'access.ownerRole': 'Owner',
  'access.modeHeading': 'Project access',
  'access.mode.anyoneWithLink': 'Anyone with the link',
  'access.mode.anyoneWithLinkHint': 'The link is the key — anyone who has it can open this project.',
  'access.mode.inviteOnly': 'Only people you invite',
  'access.mode.inviteOnlyHint':
    'Only invited addresses get in. Anyone else can ask, and waits for you to let them in.',
  'access.passwordHeading': 'Password',
  // Said explicitly because it is the one setting people expect to replace
  // the mode rather than sit beside it.
  'access.passwordSet': 'A password is set — asked in either mode.',
  'access.passwordPlaceholder': 'Set a password (optional)',
  'access.passwordSave': 'Set',
  'access.passwordRemove': 'Remove',
  'access.invitesHeading': 'Invited',
  'access.invitesEmpty': 'Nobody is invited yet.',
  'access.invitesInactiveHint':
    'The project is open to anyone with the link, so this list changes nothing until you switch above.',
  'access.invitePlaceholder': 'Email address',
  'access.inviteAdd': 'Invite',
  'access.inviteRemove': 'Remove from the list',
  'access.requestsHeading': 'Waiting',
  'access.requestsEmpty': 'Nobody is waiting.',
  'access.approve': 'Let in',
  'access.deny': 'Not now',
  'access.participantsHeading': 'People',
  'access.participantsEmpty': 'Nobody has opened this project yet.',
  'access.unnamedParticipant': 'Unnamed',
  'access.you': 'You',
  'access.revoke': 'Revoke access',
  // The second click of the in-row confirmation — deliberately says what
  // happens rather than "yes", since it sits where the first button was.
  'access.revokeConfirm': 'Remove from the project',
  'access.revoked': 'Access revoked',
  'access.restore': 'Restore access',
  'access.error.load': 'Could not load the access settings',
  'access.error.mode': 'Could not change who can join',
  'access.error.password': 'Could not change the password',
  'access.error.invite': 'Could not send the invite',
  'access.error.inviteInvalid': "That doesn't look like an email address",
  'access.error.uninvite': 'Could not remove the invite',
  'access.error.request': 'Could not answer the request',
  'access.error.block': 'Could not change access for that person',

  // (#460, release track §4) Handing out the link — the lesson list's ⋮ and
  // the editor's own menu share these. On a tablet this opens the system share
  // sheet, everywhere else it copies; the strings only describe the result, so
  // they read the same either way.
  'share.action': 'Invite',
  'room.reviewImage': 'Drawing for review',
  'share.preparingReview': 'Preparing review preview…',
  'share.reviewBackgroundFailed': 'The link works, but its preview could not be prepared. Try Share for review again.',
  'share.reviewFailed': 'Could not prepare the review image',
  'share.reviewReadyMessage': 'The drawing is ready to send for review.',
  'share.reviewReady': 'Review link ready',
  'share.review': 'Share for review',
  'share.copied': 'Link copied',
  // Said even though the link went out fine: an invite-only project does not
  // admit anyone the owner hasn't listed, and finding that out from a student
  // who couldn't get in is the worst way to learn it.
  'share.copiedInviteOnly':
    'Link copied — but only invited people get into this project. Anyone else has to ask and wait.',
  'share.inviteOnly': 'Only invited people get into this project. Anyone else has to ask and wait.',
  'share.failed': 'Could not copy the link',

  'lessons.ownerYou': 'You',
  'lessons.ownerUnknown': 'Unknown owner',
  'lessons.confirmDelete': 'Delete permanently for everyone?',
  'lessons.confirmLeave': 'Leave this project? It stays for everyone else.',
  'lessons.yesDelete': 'Yes, delete',
  'lessons.yesLeave': 'Yes, leave',
  'lessons.moveRoomTitle': 'Move project to...',
  'lessons.moveFolderTitle': 'Move folder to...',
  'lessons.error.load': 'Could not load your projects',
  'lessons.error.delete': 'Could not delete the project',
  'lessons.error.fork': 'Could not copy the project',
  'lessons.error.close': 'Could not change who can edit this project',
  'lessons.error.leave': 'Could not leave the project',
  'lessons.error.createFolder': 'Could not create the folder',
  'lessons.error.search': 'Search failed',
  'lessons.error.moveFolderCycle': "Can't move a folder into its own subfolder.",
  'lessons.error.moveFolder': 'Could not move the folder',
  // (#343) These three had no message at all: their mutations carried no
  // `onError`, so a failed rename or move reverted the card silently and
  // looked like the click had simply not registered.
  'lessons.error.renameRoom': 'Could not rename the project',
  'lessons.error.renameFolder': 'Could not rename the folder',
  'lessons.error.moveRoom': 'Could not move the project',
  'lessons.error.folderNotEmpty': 'This folder still has projects or subfolders in it — move or delete those first.',
  'lessons.error.deleteFolder': 'Could not delete the folder',

  // ── "move to..." dialog ────────────────────────────────────────────────
  'moveTo.destinationLabel': 'Destination folder path',
  'moveTo.moveHere': 'Move here',
  'moveTo.alreadyHere': 'Already in this folder',
  'moveTo.noSubfolders': 'No subfolders here.',

  // ── join gate ──────────────────────────────────────────────────────────
  'join.headingNamed': 'Join "{room}"',
  'join.heading': 'Join project',
  'join.yourName': 'Your name',
  'join.namePlaceholder': 'e.g. Alex',
  'join.password': 'Password',
  'join.passwordNeeded': 'This project is password-protected — enter it to join.',
  'join.submit': 'Join project',
  'join.submitting': 'Joining…',
  // (#231) The screens that replace the form when the answer is about the
  // person rather than about what they typed.
  'join.signIn': 'Sign in',
  'join.tryAgain': "I've signed in — try again",
  'join.waiting': 'Waiting for an answer…',
  'join.denied': 'The host has not let you in this time. You can ask again.',
  'join.askAgain': 'Ask again',
  'join.error.nameRequired': 'Name is required',
  'join.error.passwordRequired': 'Password is required',
  'join.error.notFound': "This project doesn't exist. Check the link, or ask the host to create it.",
  'join.error.wrongPassword': 'Wrong password — try again.',
  'join.error.accessRevoked': 'The host has removed your access to this project.',
  'join.error.loginRequired': 'This project is invite-only. Sign in with the address you were invited by.',
  'join.error.pendingApproval': 'Your request to join has been sent to the host. This page will let you in once they approve it.',
  'join.error.boardNotVisible': "This is a classmate's work, and the teacher hasn't opened the class's work to everyone.",
  'join.error.serverBusy': 'The server is at capacity right now. Wait a moment and try again — nothing of yours is lost.',

  // ── no WebGL (#570) ────────────────────────────────────────────────────
  // Replaces the editor when the browser refuses a WebGL context. Written for
  // the person in front of it, who did nothing wrong and mostly needs to know
  // that a restart is the usual fix; the browser's own diagnostics go
  // underneath, unlabelled, for whoever they end up showing it to.
  'webgl.heading': "Drawing won't work in this browser",
  'webgl.body': "It can't use WebGL right now — the graphics feature the canvas is built on. This is usually the browser, not the device, and usually temporary.",
  'webgl.hint.restart': 'Close the browser completely and open it again — this fixes it most of the time.',
  'webgl.hint.acceleration': 'Check that hardware acceleration is turned on in the browser settings.',
  'webgl.hint.otherBrowser': 'Or open this link in a different browser.',
  'webgl.retry': 'Try again',

  // ── something broke (#570) ─────────────────────────────────────────────
  // The error boundary's screen: the page threw and nothing under it can
  // render. Whatever was drawn is on the server already — only the page is
  // gone, which is what the second sentence is there to say.
  'error.heading': 'Something went wrong',
  'error.body': "The page ran into a problem it couldn't recover from. Reloading usually helps, and what was already drawn is safe on the server.",
  'error.reload': 'Reload the page',
  'error.toLessons': 'Go to my projects',

  // ── no such page (#572) ────────────────────────────────────────────────
  'notFound.heading': "There's no such page",
  'notFound.body': "The address doesn't lead anywhere in Grafetto. If it came from someone else, ask them for the link again — a room link looks like grafetto.com/room/… and nothing more.",
  'notFound.toLessons': 'Go to my projects',
  'notFound.create': 'Start a new project',
  // (#587) Shown instead of the whole app when the server refuses this
  // account. No "write to us" line: there is no support address yet, and
  // naming one that bounces is worse than naming none.
  'banned.heading': 'This account has been blocked',
  'banned.body': 'Access to Grafetto has been suspended for this account.',
  'banned.reload': 'Reload',

  // ── project: header & canvas actions ───────────────────────────────────
  'room.home': 'Grafetto — leave this project',
  'room.confirmLeaveTitle': 'Leave this project?',
  'room.storageBlocked': 'Drawing paused. Recent changes could not be saved. Keep this tab open and free up space or reconnect to the internet.',
  'room.unsavedLeave': 'Leaving now will discard unsaved changes. Leave anyway?',
  'room.confirmLeaveMessage': 'The drawing stays in the project and you can open it again from My Projects.',
  'room.confirmLeave': 'Leave',
  'room.confirmLeaveStay': 'Stay',
  // (#216) The header name doubles as its own rename field for the owner.
  'room.rename': 'Rename this project',
  'feedback.title': 'Feedback',
  'feedback.problem': 'Problem',
  'feedback.idea': 'Idea',
  'feedback.review': 'Review',
  'feedback.problemHint': 'What did you do, what happened, and what did you expect?',
  'feedback.message': 'Your message',
  'feedback.contact': 'How can we reply? (optional)',
  'feedback.details': 'Technical details are sent with your message',
  'feedback.detailsHint': 'Grafetto version, browser, operating system and connection status. Your drawing and room link are not included.',
  'feedback.error': 'Could not send. Your text is here. Check your connection and try again.',
  'feedback.send': 'Send',
  'feedback.thanks': 'Thank you! Report',
  'feedback.close': 'Close',
  'room.settings': 'Settings',
  'room.minimalUi': 'Minimal UI',
  'room.fullscreen': 'Fullscreen',
  'room.exitFullscreen': 'Exit fullscreen',
  'room.freezeState.on': 'Frozen',
  'room.freezeState.off': 'Not frozen',
  'room.freezeToast.on': 'Drawing on this board is frozen for students. The teacher can continue drawing.',
  'room.freezeToast.off': 'Students can draw on this board again.',
  'room.freeze': 'Freeze this board — pause students’ drawing here',
  'room.freezeShort': 'Freeze board',
  'room.unfreeze': 'Unfreeze this board — let students draw here again',
  'room.unfreezeShort': 'Unfreeze board',
  'room.zoom': 'Zoom — drag up/down to adjust, click to reset to 100%',
  'room.rotation': 'Rotation — drag up/down to turn the canvas, click for a quarter turn  ({hotkey} to reset)',
  // (#458) The lock beside the rotation readout, and what that readout says
  // for itself once it is no longer a control.
  'room.rotationLock': 'Lock canvas rotation',
  'room.mirror': 'Mirror canvas',
  'room.mirrorHorizontal': 'Mirror canvas horizontally',
  'room.mirrorVertical': 'Mirror canvas vertically',
  'room.rotationUnlock': 'Unlock canvas rotation',
  'room.rotationLockedHint': 'Rotation locked at {angle}°',
  'room.fitCanvas': 'Fit canvas',
  // (#362) The button on minimal UI's zoom/rotation strip. Says "view" rather
  // than naming both values: it sits next to them, and "Reset zoom and
  // rotation" would be wider than the two numbers it follows.
  'room.viewportFit': 'Fit',
  'room.viewportReset': 'Reset view',
  'room.undo': 'Undo',
  'room.undoTitle': 'Undo  {hotkey}',
  'room.redo': 'Redo',
  'room.redoTitle': 'Redo  {hotkey}',
  'room.layersFile': 'Download layers',
  'room.psdLimits': 'Exports the current board without paper or background. Brush effects are baked into each layer. Masks are baked into the layer.',
  'room.oraLimits': 'Exports the current board without paper or background. Brush effects are baked into each layer. Clipping and alpha lock are omitted. Masks are baked into the layer.',
  'room.layerExportError': 'Could not save layers. Wait for painting to finish. Large boards or many layers may exceed the memory limit.',
  'pen.holdShapes': 'Hold the pen for lines and ellipses',
  'pen.holdHint': 'Pause at the end of a pencil stroke. Lift to accept the shape or move to restore the stroke.',
  'room.enterText': 'Enter text',
  'pen.aids': 'Drawing aids',
  'pen.mirror': 'Symmetry',
  'room.rasterize': 'Rasterize',
  'room.fontFamily': 'Font',
  'room.systemFont': 'System default',
  'room.deviceFonts': 'Device fonts',
  'room.fontFile': 'Open file',
  'room.fontSearch': 'Search fonts',
  'room.cyrillic': 'Cyrillic',
  'room.missingFont': 'Font unavailable. Load it or choose a replacement.',
  'room.loadingFont': 'Loading font…',
  'room.textFailure': 'Could not save text',
  'room.moveText': 'Move',
  'room.shortText': 'Text',
  'room.editText': 'Edit text',
  'room.textPosition': 'Tap the sheet or drag the text into place.',
  'room.emptyWarp': 'This layer is empty. Draw a stroke or select a layer with artwork.',
  'layers.lockAlphaShort': 'Lock α',
  'pen.symmetry': 'Symmetry on a fixed sheet · pencil, liner, charcoal and eraser',
  'pen.off': 'Off',
  'pen.vertical': 'Vertical',
  'pen.horizontal': 'Horizontal',
  'pen.axis': 'Axis position',
  'editorSettings.stabilization': 'Pen stabilization',
  'editorSettings.historyTaps': 'Two fingers to undo, three to redo',
  'room.timelapse': 'Time-lapse',
  'room.noHistory': 'No drawing history is available.',
  'room.timelineWarning': 'Only available actions on this sheet are shown, without idle time. Earlier actions may be missing. Erased marks may appear. Review before sharing.',
  'room.videoError': 'Could not create a WebM video in this browser.',
  'room.sheet': 'Canvas size',
  'room.leftInset': 'Left',
  'room.topInset': 'Top',
  'room.sheetWidth': 'Width',
  'room.sheetHeight': 'Height',
  'room.applySheet': 'Apply',
  'room.sheetLocked': 'Unlock all layers to resize the sheet.',
  'room.textLayer': 'Text layer',
  'room.fontSize': 'Size (px)',
  'room.textColor': 'Color',
  'room.textChanged': 'This layer changed or is locked. Reopen the dialog.',
  'room.liquify': 'Liquify',
  'room.liquifyHint': 'Drag on the artwork. Undo each stroke separately.',
  'room.liquifyBlocked': 'Select a visible, unlocked raster layer.',
  'room.warpRadius': 'Radius',
  'room.warpStrength': 'Strength',
  'room.sheetHint': 'Negative offsets extend the sheet. Use dimensions from 100 to 4096 pixels.',
  'room.saveProject': 'Save all boards · .grafetto',
  'room.saveBoard': 'Save board · .grafetto',
  'create.openProject': 'Open .grafetto or PSD',
  'create.openCopy': 'Open copy',
  'create.onlineProject': 'This file contains multiple boards. Opening it creates a private copy on the server. If the connection drops, the copy may be incomplete.',
  'create.psdWarning': 'Only 8-bit RGB layers are supported. Masks, effects, text and unsupported blends may look different or be missing. Keep the original.',
  'create.projectError': 'Could not open a copy. Check the file format, file size and available storage.',
  'room.export': 'Export',
  'room.exportTitle': 'Export PNG',
  'room.saveSession': 'Save',
  'room.saveSessionTitle': 'Save session as JSON',
  // (#329) The header's "≡" — export/save/settings, everything reached for
  // between strokes rather than during one.
  'room.menu': 'Menu',
  // Same exit as the wordmark, spelled out — the logo is only recognisable as
  // a way out once you've tried it.
  'room.leave': 'Leave project',
  'room.confirmUndo': 'Undo will remove a layer that has content from other participants. Continue?',
  'room.confirmRedo': 'Redo will remove a layer that has content from other participants. Continue?',
  'room.structuralHistoryExpired': 'There is not enough history to undo or redo safely. The layers were preserved.',
  'room.moveDenied': 'Cannot move. Check the positions of the layers and folders.',
  'room.mergeDenied': 'Cannot merge. Check the source layers and try again.',
  'room.duplicateDenied': 'Cannot duplicate. Check the source layer and try again.',
  'room.undoMergePeer': 'Cannot undo merge. Other participants have drawn on the merged layer.',
  'room.undoMergeDenied': 'Cannot undo merge. The layer is protected or other actions depend on it.',
  'room.redoMergeDenied': 'Cannot repeat merge. The source layers were preserved.',
  'room.staleDelete': 'Layer not deleted. Review the drawing and folder contents before deleting again.',
  'room.deleteDenied': 'Cannot delete this layer. Check access and whether the layer still exists.',
  'room.redoPeerWork': 'Cannot repeat deletion. Other participants have edited this layer since it was restored.',
  'room.redoDeleteDenied': 'Cannot repeat deletion. Other actions depend on this layer.',
  'room.undoPeerWork': 'Cannot undo layer creation. Other participants have worked on this layer.',
  'room.undoDependentWork': 'Cannot undo creation. Other layers or actions depend on it.',
  'room.dryChanged': 'Could not dry the paper. Check the changes on the canvas and try again.',
  'room.noteChanged': 'This note has changed. Check the latest version before trying again.',
  'room.staleClear': 'Layer not cleared. Check the latest drawing and choose “Clear layer” again.',
  'room.clearDenied': 'Cannot clear this layer. Check access and whether the layer still exists.',
  'room.historyExpired': 'This stroke is too old to undo or redo.',
  'room.offlineSharedAction': 'No connection to the project — this action affects shared layers and becomes available again once you reconnect.',
  // The one-line reason shown on every network action disabled while the room
  // is offline (menu items, buttons, panels) — tooltips and notices, not a
  // banner: the connection banner already says "no connection"; this says why
  // *this control* is greyed out and that it comes back on its own.
  'room.offlineAction': 'No connection — this action needs the project to be online. It becomes available again once you reconnect.',

  // ── project: side panel ────────────────────────────────────────────────
  'room.panel.layers': 'Layers',
  'room.panel.color': 'Color',
  'room.panel.toolSettings': 'Tool settings',
  'room.panel.participants': 'Participants',
  'room.panel.class': 'Class',
  'room.noToolSettings': 'This tool has no settings yet.',
  'room.nibAngle': 'Nib angle',

  // ── project: participants & status banners ─────────────────────────────
  'room.participant.owner': 'owner',
  'room.participant.atTeacher': 'On the teacher’s board',
  'room.participant.drawingFrozen': 'Drawing frozen',
  'room.participant.frozen': 'frozen by owner',
  'room.participant.freeze': 'Freeze {name}',
  'room.participant.unfreeze': 'Unfreeze {name}',
  // (#328) Participants panel. The freeze/unfreeze labels here are menu items
  // on an already-named row, so they don't repeat the name the way the old
  // hover-badge tooltips above had to.
  'room.participants.you': '(you)',
  'room.participants.empty': 'Nobody else is here yet.',
  'room.participants.freeze': 'Freeze drawing',
  'room.participants.visit': 'Go to participant',
  'room.participants.unfreeze': 'Unfreeze drawing',
  'room.participants.ban': 'Block',
  'room.participants.banUnavailable': 'Project access control is not built yet',
  // (#380) The waiting queue, surfaced in the participants tab so the owner
  // finds out mid-lesson. The row's own buttons reuse `access.approve` /
  // `access.deny` on purpose — same decision, same two words, wherever it is
  // made from.
  'room.joinQueue.heading': 'Waiting to join',
  'room.joinQueue.badge': {
    one: '{n} person is waiting to join',
    other: '{n} people are waiting to join',
  },
  'room.frozenEveryone': 'The teacher has paused students’ drawing on this board.',
  'room.frozenYou': 'The project owner has paused your drawing.',
  // (#222) Two readers, two different next steps — the owner wants back in,
  // everyone else wants a copy of their own to work in.
  'room.closedOwner': 'This project is closed for editing — including for you.',
  'room.closedMember': 'This project is closed for editing.',
  // (#227/#231) Removed from the project while in it. Stays up until
  // dismissed: the next thing this person tries to draw will not be saved,
  // and a notice that faded after four seconds would leave them working into
  // a room that no longer accepts it.
  'room.kicked': 'The host has removed your access to this project. Nothing you draw from now on will be saved.',
  // (#385) Shown when the join-time replay could not apply every operation —
  // the canvas shows less than the project actually contains. Says "on this
  // device" because that is the honest scope: the project itself is intact on
  // the server, and this client deliberately will not write its own partial
  // canvas back over it.
  'room.replayIncomplete': 'Some of this project could not be drawn on this device, so what you see is incomplete. Nothing has been lost — reopening the project usually fixes it. Until then, this device will not save previews or restore points for it.',
  // (#232) Said out loud rather than logged: the project is already
  // invite-only, so an invite that didn't land is a student who will be stuck
  // asking to be let in. Fixable in the access panel.
  'room.invitesFailed': "{count} invitation(s) couldn't be sent. Add them again under Access.",
  'room.reopen': 'Reopen',
  'room.takeCopy': 'Take a copy',
  'room.error.rename': 'Could not rename the project',
  'room.error.reopen': 'Could not reopen the project',
  'room.error.takeCopy': 'Could not make your copy',

  // ── (#176, ADR 014) Boards — the pages of one lesson ─────────────────────
  // "Board", not "page": a page turns for everyone, a board is somewhere the
  // teacher stands, and a student can stay behind on another one. The chip
  // is the way back.
  'boards.title': 'Boards',
  'boards.add': 'New board',
  'boards.teacherHere': 'The teacher is on this board',
  'boards.youAreHere': 'You are on this board',
  'boards.teacherOn': 'Teacher is on “{name}”',
  'boards.rename': 'Rename',
  'boards.moveUp': 'Move up',
  'boards.moveDown': 'Move down',
  'boards.delete': 'Delete board',
  'boards.deleteTitle': 'Delete “{name}”?',
  'boards.deleteMessage': 'Everything drawn on this board goes with it, for everyone. This cannot be undone.',
  'boards.people': {
    one: '{n} person on this board',
    other: '{n} people on this board',
  },
  'boards.error.create': 'Could not add a board',
  'boards.error.rename': 'Could not rename the board',
  'boards.error.reorder': 'Could not move the board',
  'boards.error.delete': 'Could not delete the board',
  // (#595, ADR 015) Class mode: assignment rounds, the class grid, hands.
  'class.title': 'Class',
  'class.assignments': "Assignments",
  'class.noPresence': "No one here",
  'class.assignmentPresence': "{here} of {total} on the assignment",
  'class.onAssignment': "On task",
  'class.yourBoard': "Your board",
  'class.gridSize': "Thumbnail size",
  'class.gridSize.large': "Large",
  'class.gridSize.medium': "Medium",
  'class.gridSize.small': "Small",
  'class.backToGrid': "Back to works",
  'class.floatingControls': "Class and voice controls",
  'class.invite': "Invite everyone",
  'class.inviteBoard': 'The teacher invites you to the shared board',
  'class.inviteWork': "The teacher invites you to see {name}’s work",
  'class.goToInvitation': "Go to board",
  'class.invitationUnavailable': "This invitation is no longer available",
  'class.places': 'Where the class is',
  'class.myBoards': 'My boards',
  'class.here': 'Class is here',
  'class.atTeacher': 'With me',
  'class.returnToOwnCanvas': 'Return to my canvas',
  'class.monitor.open': 'Watch teacher’s board',
  'class.monitor.close': 'Close viewer',
  'class.monitor.resize': 'Resize teacher’s board viewer',
  'class.teacherBoard': "Teacher's board",
  'class.gather': 'Everyone to me',
  'class.sendHere': 'Send everyone here',
  'class.newAssignment': 'New assignment',
  'class.toMyWork': 'To my work',
  'class.allWorks': 'All works',
  'class.allWorksOf': 'All works: {name}',
  'class.shownToAll': 'Shown to everyone: {name}',
  'class.lowerHandOf': "Lower {name}'s hand",
  'class.openWorkOf': "Open {name}'s work",
  'class.handsBadge': 'raised hands: {n}',
  'class.defaultName': 'Assignment {n}',
  'class.assignmentName': 'Assignment name',
  'class.start': 'Hand out',
  'class.startHint': 'Choose a name and click “Hand out”. Every student in the lesson gets a blank board of their own and goes to it. Anyone absent now gets one when you send the class back here.',
  'class.spotlight': 'Show everyone',
  'class.spotlightOff': 'Stop showing',
  'class.spotlightOn': 'Shown to everyone',
  'class.handRaised': 'Hand raised',
  'class.raiseHand': 'Raise hand',
  'class.lowerHand': 'Lower hand',
  'class.present': 'In the lesson',
  'class.absent': 'Not in the lesson',
  'class.notStarted': 'Nothing yet',
  'class.updatedJustNow': 'updated just now',
  'class.updatedMinutes': 'updated {n} min ago',
  'class.noStudents': 'There were no students in the lesson when this was handed out. Anyone who joins now gets a board.',
  'class.barLabel': "{name}'s board",
  'class.previous': 'Previous student',
  'class.next': 'Next student',
  'class.editInWork': 'Edit the work',
  'class.editInWorkHint': "Off: what you draw is a remark over the work. On: you draw in the student's own layers.",
  'class.chipOwnWork': 'Back to your work',
  'class.returnToTeacherBoard': 'Back to the teacher’s board',
  'class.chipSpotlight': "The teacher is showing {name}'s work",
  'class.teacherWatching': 'The teacher is looking at your work',
  'class.readOnly': "{name}'s work — you can look, not draw",
  'class.backToOwn': 'To my work',
  'class.error.start': 'Could not hand out the assignment',
  'class.visibility.heading': 'Work in class',
  'class.visibility.label': "Students see each other's work",
  'class.visibility.hint': 'Off: only you and the student see a student’s board. On: the whole class can look at every board — drawing on it stays the student’s and yours.',
  // (#201) The queue is durable, so these describe a delay, never a loss —
  // the wording has to carry that, since the whole point is to stop people
  // concluding their work is gone.
  // (#313) Shown instead of the preloader when the project can't load because
  // there's no connection. Three things, in order: why, that the work is
  // safe, and that nothing needs doing about it.
  'room.offline.title': 'No connection',
  'room.offline.body': 'This project lives on the server, so opening it needs a connection.',
  'room.offline.pending': {
    one: 'Your {n} unsent change is safe on this device and will be sent automatically.',
    other: 'Your {n} unsent changes are safe on this device and will be sent automatically.',
  },
  'room.offline.retrying': 'Trying to reconnect…',

  // (#346) The paper texture failed to load. Deliberately says what it means
  // for the person rather than what failed technically: without the texture
  // the engine refuses every stroke, so the honest headline is that the room
  // cannot be drawn in — and the honest reassurance is that nothing of theirs
  // is at stake, since this happens before anything of theirs is on screen.
  'room.paperFailed.title': "The paper didn't load",
  'room.paperFailed.body': 'Drawing needs the paper texture, so the project stays closed until it loads. Nothing has been lost — the drawing is on the server.',
  'room.paperFailed.retry': 'Try again',
  'room.paperFailed.retrying': 'Loading…',

  // (#533) The room's stored pixels did not arrive. Deliberately says the
  // drawing is safe before it says anything else: what this screen looks like
  // from the reader's side is their lesson gone, and the one thing they need
  // to know first is that it is not.
  'room.restoreFailed.title': "The drawing didn't load",
  'room.restoreFailed.body': 'The connection dropped before the drawing arrived, so the project stays closed rather than showing you a blank sheet. Nothing has been lost — everything is on the server.',
  // (#538) The other way a room can fail to open: the pixels arrived and
  // putting them on screen threw. Deliberately vague about the cause, because
  // we do not know it at the moment this is shown — the reports behind it are
  // both a tablet running out of graphics memory and a bug of our own — and
  // naming the wrong one is the same mistake as saying nothing.
  'room.restoreFailed.bodyDevice': 'Something went wrong while the project was being put together on this device, so it stays closed rather than showing you a blank sheet. Nothing has been lost — everything is on the server, and the failure has been reported.',
  'room.restoreFailed.retry': 'Try again',
  'room.glLost.title': 'The graphics stopped working',
  'room.glLost.body': "This device's browser reset its graphics and did not bring them back, so what you see here is no longer the drawing. Nothing has been lost — everything is on the server. Reloading the page brings the drawing back.",
  'room.glLost.retry': 'Reload',
  'room.connection.offline': 'No connection — reconnecting…',
  'room.connection.offlineWithPending': {
    one: 'No connection. {n} change is saved on this device and will be sent once you reconnect.',
    other: 'No connection. {n} changes are saved on this device and will be sent once you reconnect.',
  },
  // (#376) The header's permanent save indicator, which took over the case
  // the connection banner used to cover with "Saving N strokes…" — see
  // SyncIndicator.tsx for why that stopped being a message and became a state.
  'room.sync.saved': 'Saved',
  'room.sync.syncing': 'Syncing…',
  // Says only that nothing can be sent right now. The reassurance that it is
  // kept and will go out later is ConnectionBanner's line, and repeating it
  // here in two words would be a promise too short to be believed.
  'room.sync.offline': 'No connection',
  'room.connection.held': 'Conflicting changes kept on this device ({n}).',
  'room.connection.fork': 'Open in a copy',
  'room.connection.separate': 'Move to new layers',
  'room.connection.export': 'Download JSON',
  'room.connection.stalled': {
    one: '{n} change could not be sent yet — it is kept on this device and will be retried.',
    other: '{n} changes could not be sent yet — they are kept on this device and will be retried.',
  },
  'room.lostWork': 'Some of what you drew was not saved — the layer was deleted by another participant.',
  // (#312) The recoverable case: the strokes came back and are already on a
  // new layer by the time this shows.
  'room.lostWork.recoveredOne':
    'The “{name}” layer was deleted while you were drawing. Your strokes were restored onto a separate layer.',
  'room.lostWork.recoveredMany': {
    other: '{n} layers you were drawing on were deleted. Your strokes were restored onto separate layers.',
  },
  'room.lostWork.undo': 'Undo',
  'room.lostWork.restoredLayerName': '{name} (restored)',
  'room.lostWork.unnamedLayer': 'Deleted layer',

  // ── project: loading flavor text ───────────────────────────────────────
  'room.loading.copy.1': 'Tracing the layers...',
  'room.loading.copy.2': 'Unrolling carbon paper...',
  'room.loading.copy.3': 'Copying every stroke...',
  'room.loading.copy.4': 'Checking we traced everything...',
  'room.loading.1': 'Sharpening pencil...',
  'room.loading.2': 'Gluing paper to canvas...',
  'room.loading.3': 'Arranging layers...',
  'room.loading.4': 'Mixing graphite...',
  'room.loading.5': 'Setting up easel...',
  'room.loading.6': 'Dusting off eraser...',
  'room.loading.7': 'Unrolling paper...',
  'room.loading.8': 'Sorting pencils by grade...',
  // (#345) Shown instead of the rotating flavour text while the paper texture
  // is actually downloading — the one part of the room load with a real
  // percentage. Names the paper rather than saying "Loading" so the megabyte
  // count underneath reads as explaining itself.
  'room.loading.paper': 'Unrolling the paper...',

  // ── tools ──────────────────────────────────────────────────────────────
  // (#544) The one rail button all seven materials now live behind. Its
  // tooltip has to do two jobs the per-material tooltips did not: name what is
  // in hand, and say that there is a choice behind it at all.
  'tool.drawing': 'Drawing tool',
  'tool.drawingTitle': '{tool} — tap again or hold to pick another drawing tool',
  // The pencil is the one material with hotkeys of its own that have
  // nowhere else to be announced — the grade picker beside it is a 40 px
  // square with no room for a hint.
  'tool.drawingTitlePencil':
    '{tool} ({hotkeys} for harder / softer grade) — tap again or hold to pick another drawing tool',
  'tool.pencil': 'Pencil',
  'tool.pencilTitle': 'Pencil  ({hotkeys} for harder / softer grade)',
  'tool.eraser': 'Eraser',
  'tool.eraserTitle': 'Eraser  {hotkey}',
  'tool.smudge': 'Smudge',
  'tool.smudgeTitle': 'Smudge — blend graphite already on the page  {hotkey}',
  'tool.charcoal': 'Charcoal',
  'tool.charcoalTitle': "Charcoal — loose carbon stick; grabs the paper's tooth, crumbles, sheds dust  {hotkey}",
  'tool.liner': 'Liner',
  'tool.linerTitle': 'Liner — ink pen, near-constant line width  {hotkey}',
  'tool.marker': 'Marker',
  'tool.markerTitle': 'Marker — two-nib (bullet/chisel) marker rendering  {hotkey}',
  'tool.field.water': 'Water',
  'tool.field.pigment': 'Pigment',
  'tool.field.mix': 'Mix',
  'tool.watercolorMix.dry': 'Dry',
  'tool.watercolorMix.damp': 'Damp',
  'tool.watercolorMix.wet': 'Wet',
  'tool.watercolor.dryAll': 'Dry everything',
  'tool.watercolor': 'Watercolor',
  'tool.watercolorTitle': 'Watercolor \u2014 transparent wash; glaze a second pass over a dry one to deepen it  {hotkey}',
  'tool.digitalBrush': 'Krita brush',
  'tool.digitalBrushTitle': 'Digital brush — round, textured, bristle, mixing and scatter brushes; the only tool here that imitates no real material  {hotkey}',
  'tool.field.brush': 'Brush',
  'tool.field.sizeFromPressure': 'Pressure changes size',
  'tool.field.opacityFromPressure': 'Pressure changes α',
  'tool.brush.softRound': 'Soft round',
  'tool.brush.mediumRound': 'Medium round',
  'tool.brush.hardRound': 'Hard round',
  'tool.brush.inkRound': 'Ink round',
  'tool.brush.opaquePaint': 'Opaque paint',
  'tool.brush.flat': 'Flat',
  'tool.brush.texturedPaint': 'Textured paint',
  'tool.brush.bristle': 'Bristle',
  'tool.brush.mixer': 'Mixing brush',
  'tool.brush.airbrush': 'Airbrush',
  'tool.brush.chalk': 'Chalk',
  'tool.brush.grain': 'Grain',
  'tool.brush.screentone': 'Screentone',
  'tool.brush.splatter': 'Splatter',
  'tool.brush.grass': 'Grass',
  'tool.brush.foliage': 'Foliage',
  'tool.brushGroup.line': 'Line',
  'tool.brushGroup.paint': 'Paint',
  'tool.brushGroup.wet': 'Digital watercolor',
  'tool.brush.wetOnWet': 'Wet-in-wet',
  'tool.brush.wetWash': 'Wash',
  'tool.brush.wetEdge': 'Wet edge',
  'tool.brush.granulating': 'Granulating',
  'tool.brush.dryWash': 'Dry brush',
  'tool.brush.wetBands': 'Glazed bands',
  'tool.brush.sponge': 'Sponge',
  'tool.brush.gouache': 'Gouache',
  'tool.brushGroup.soft': 'Soft',
  'tool.brushGroup.texture': 'Texture',
  'tool.brushGroup.scatter': 'Scatter',
  'tool.brushPen': 'Brush pen',
  'tool.brushPenTitle': 'Brush pen — flexible ink nib; line width follows your pressure  {hotkey}',
  'tool.hand': 'Hand',
  'tool.handTitle': 'Hand — drag to move the canvas, hold Shift to rotate it. Hold Space for the same without leaving your tool  {hotkey}',
  'tool.eyedropper': 'Eyedropper',
  'tool.eyedropperTitle': 'Eyedropper — pick a color from the canvas and go back to your tool  {hotkey}',
  'tool.ruler': 'Ruler',
  'tool.rulerTitle': 'Ruler — drag a straight edge; strokes drawn near it snap to its line and show the distance  {hotkey}',
  'tool.transform': 'Transform',
  'tool.transformTitle': 'Transform — move/scale/rotate/skew the active layer or current selection. Enter applies, Esc cancels  {hotkey}',
  'tool.selection': 'Select',
  'tool.selectionTitle': 'Select — mark a region, then move it with Transform, or cut/copy/paste it. Esc clears it  {hotkey}',
  'tool.fill': 'Fill',
  'tool.shape': 'Shape',
  'tool.shapeTitle': '{shape} — drag one out; tap again or hold to pick another shape. Shift constrains, Alt draws from the centre. Enter applies, Esc cancels',
  // (#525) The four shapes, which are the kind picker's options rather than
  // four tools. No {hotkey} yet — see the annotation tools above for why a
  // placeholder with nothing to fill it is worse than none.
  'tool.rectangle': 'Rectangle',
  'tool.rectangleTitle': 'Rectangle — drag a frame; Shift keeps it square, Alt draws from the centre. Enter applies, Esc cancels',
  'tool.ellipse': 'Ellipse',
  'tool.ellipseTitle': 'Ellipse — drag a frame; Shift makes it a circle, Alt draws from the centre. Sector and ring are in its settings',
  'tool.polystar': 'Star',
  'tool.polystarTitle': 'Star — a polygon at zero starness, a star above it; set the number of points in its settings',
  'tool.line': 'Line',
  'tool.lineTitle': 'Line — drag from one end to the other; Shift snaps the angle',
  'tool.grid': 'Grid',
  'tool.gridTitle': 'Construction grid  {hotkey}',
  // (#509/#510) No {hotkey} in either title, unlike every tool above: neither
  // annotation tool has one yet. A placeholder with nothing to fill it prints
  // the braces.
  'tool.annotateText': 'Note',
  'tool.annotateTitle': 'Note — tap the drawing and write a remark over it. Notes are not part of the picture',
  'tool.annotatePen': 'Annotation pen',
  'tool.annotatePenTitle': 'Annotation pen — circle or point at something over the drawing. Marks are not part of the picture',
  'tool.annotateEraser': 'Annotation eraser',
  'tool.annotateEraserTitle': 'Annotation eraser — drag over notes and pen marks to remove them. It never touches the drawing',
  'tool.annotationsClear': 'Remove all annotations',
  'tool.annotationsClearTitle': 'Remove all annotations — every note and pen mark in the room, for everyone. Undo brings them back',
  'room.annotationMode': 'Annotations',
  'room.annotationModeTitle': 'Annotations — swaps the toolbar for notes and the annotation pen. Nothing here touches the drawing',
  'room.annotationsHide': 'Hide notes',
  'room.annotationsShow': 'Show notes',

  // ── tool settings (TOOL_SCHEMAS field labels and enum options) ─────────
  'tool.field.grade': 'Grade',
  'tool.field.size': 'Size',
  'tool.field.opacity': 'α',
  'tool.field.color': 'Color',
  'tool.field.type': 'Type',
  'tool.field.nib': 'Nib',
  'tool.field.angle': 'Angle',
  'tool.field.anchor': 'Nib angle relative to',
  'tool.anchor.canvas': 'Paper',
  'tool.anchor.screen': 'Screen',
  'tool.anchor.barrel': 'Pen',
  'tool.field.strength': 'Strength',
  'tool.field.addToPalette': 'Add to palette on pick',
  'tool.field.eraseThroughLayers': 'Erase through layers',
  'tool.field.mode': 'Mode',
  'tool.field.keepProportions': 'Keep proportions',
  'tool.field.lockRuler': 'Pin ruler',
  'tool.field.keepRulerVisibleHint': 'The ruler stays on the canvas when you switch tools.',
  'tool.field.perspective': 'Two vanishing points',
  'tool.field.rulerSnap': 'Snap strokes',
  'tool.field.showGrid': 'Show grid',
  'tool.field.gridCellWidth': 'Cell width',
  'tool.field.gridCellHeight': 'Cell height',
  'tool.field.gridColor': 'Grid color',
  'tool.field.gridAutoSize': 'Auto',
  'tool.field.selectionMode': 'Selection mode',
  'tool.selection.replace': 'Replace',
  'tool.selection.add': 'Add',
  'tool.selection.subtract': 'Subtract',
  'tool.selection.wand': 'Magic wand',
  'tool.selection.visible': 'All visible',
  'tool.selection.tooLarge': 'Unable to select this region. Try a smaller area or a different tolerance.',
  'tool.field.selectionShape': 'Shape',
  // Fill (#453). "Bleed under line" rather than "expand": what the number does
  // is push paint under the ink so no pale seam is left, and naming the effect
  // is the only way a slider that moves an invisible edge by one pixel means
  // anything on sight.
  'tool.field.fillSource': 'Boundaries from all visible layers',
  'tool.field.tolerance': 'Tolerance',
  'tool.field.gapClose': 'Close gaps',
  'tool.field.fillExpand': 'Bleed under line',
  // Shapes (#529). "Stroke" and "Fill" name the two colours a shape carries;
  // every other tool has one, so these are the first labels in the app that
  // have to say which colour they mean.
  'tool.field.strokeColor': 'Stroke',
  'tool.field.strokeOn': 'Stroke',
  'tool.field.strokeWidth': 'Stroke width',
  'tool.field.strokeAlign': 'Stroke position',
  'tool.strokeAlign.inside': 'Inside',
  'tool.strokeAlign.center': 'Centred',
  'tool.strokeAlign.outside': 'Outside',
  'tool.field.fillColor': 'Fill',
  'tool.field.fillOn': 'Fill',
  'tool.field.cornerRadius': 'Corner radius',
  'tool.field.strokeJoin': 'Corners',
  'tool.strokeJoin.miter': 'Sharp',
  'tool.strokeJoin.round': 'Rounded',
  'tool.field.startAngle': 'Start angle',
  'tool.field.endAngle': 'End angle',
  'tool.field.innerRadius': 'Inner radius',
  'tool.field.closePath': 'Close the outline',
  'tool.field.points': 'Points',
  'tool.field.starness': 'Starness',
  'tool.field.rotation': 'Rotation',
  'tool.field.strokeCap': 'Ends',
  'tool.strokeCap.butt': 'Flat',
  'tool.strokeCap.round': 'Round',
  'tool.strokeCap.square': 'Square',
  'tool.field.snapAngle': 'Snap the angle',
  'room.shape.stroke': 'Stroke colour',
  'room.shape.fill': 'Fill colour',
  'room.shape.swap': 'Swap stroke and fill',
  'room.shape.none': 'No colour',
  'room.shape.width': 'Width',
  'room.shape.height': 'Height',
  'room.shape.ratio': 'Proportions',
  'room.shape.ratioFree': 'Free',
  'tool.field.tiltResponse': 'Tilt response',
  'tool.field.pressureResponse': 'Pressure response',
  // The three curve shapes (#409). Named for how the tool answers the stylus,
  // not for their history — "the one from before" means nothing to anyone who
  // wasn't here, and the graph beside each name is what actually distinguishes
  // them.
  'tool.tiltResponse.restrained': 'Restrained',
  'tool.tiltResponse.smooth': 'Smooth',
  'tool.tiltResponse.linear': 'Linear',
  // How firm the brush pen's nib feels (#454) — named for the nib, not for
  // the curve, for the same reason the tilt responses above are.
  'tool.pressureResponse.soft': 'Soft',
  'tool.pressureResponse.normal': 'Normal',
  'tool.pressureResponse.firm': 'Firm',
  'tool.charcoalType.vine': 'Vine',
  'tool.charcoalType.willow': 'Willow',
  'tool.charcoalType.compressed': 'Compressed',
  'tool.nib.bullet': 'Bullet',
  'tool.nib.round': 'Round',
  'tool.nib.chisel': 'Chisel',
  'tool.nib.flex': 'Flexible',
  'tool.selectionShape.rectangle': 'Rectangle',
  'tool.selectionShape.polygon': 'Point lasso',
  'tool.selectionShape.freehand': 'Freehand lasso',
  'selection.copy': 'Copy',
  'selection.cut': 'Cut',
  'selection.paste': 'Paste',
  'selection.delete': 'Delete contents',
  'selection.clear': 'Deselect',
  'tool.transformMode.free': 'Free transform',
  'tool.transformMode.rotateSkew': 'Rotate & Skew',
  'tool.transformMode.distort': 'Distort',

  // ── color palette ──────────────────────────────────────────────────────
  'palette.hexColor': 'Hex color',
  'palette.open': 'Palette',
  'palette.openLabel': 'Open palette',
  'palette.closeLabel': 'Close palette',
  'palette.openPicker': 'Open color picker',
  'palette.selectColor': 'Select color {color}',
  'palette.add': 'Add to palette',
  'palette.remove': 'Remove from palette',
  'palette.dragPanel': 'Drag to move',
  // ── the floating panel's eight slots ───────────────────────────────────
  // A slot's own title names what is in it and how to change it; the chooser
  // entries name what they would put there. The role entries are the two that
  // cannot be named by their icon alone — the icon shows the tool the role
  // currently resolves to, so only the label says it is a role at all.
  'palette.slotHold': '{item} — hold to change this slot',
  'palette.slotEmpty': 'Empty slot',
  'palette.slotEmptyHold': 'Empty slot — hold to put a tool here',
  'palette.slotClear': 'Leave empty',
  // (#544) The group slots' own tooltip. It has to carry one gesture more than
  // the plain one above — the second tap — because that is the only place on
  // the panel where the gesture exists to be learned from.
  'palette.slotGroupHold': '{item} — tap again to pick another, hold to change this slot',
  'palette.mode': 'Picker shape',
  'palette.mode.bar': 'Hue strip',
  'palette.mode.ring': 'Hue ring',
  'palette.mode.triangle': 'Hue triangle',

  // ── side panel chrome ──────────────────────────────────────────────────
  'sidePanel.collapse': 'Collapse',
  'sidePanel.collapseTab': 'Collapse {title}',
  'sidePanel.openTab': 'Open {title}',

  // ── layers panel ───────────────────────────────────────────────────────
  'layers.blend': 'Blend mode',
  'layers.blend.normal': 'Normal',
  'layers.blend.multiply': 'Multiply',
  'layers.blend.screen': 'Screen',
  'layers.mask': 'Layer Mask',
  'layers.addMask': 'Add Layer Mask',
  'layers.maskHint': 'Black hides, white reveals',
  'layers.maskDetached': 'Drag the mask above a layer or folder',
  'layers.blend.overlay': 'Overlay',
  'layers.alphaHint': 'Paint inside existing marks. Turn off alpha lock to erase.',
  'layers.alphaLock': 'Alpha Lock',
  'layers.clip': 'Clipping Mask',
  'layers.clipHint': 'Show paint within the layer below',
  'layers.clipNeedsBase': 'Requires a layer below',
  'layers.opacity': 'α',
  'layers.addLayer': 'Add layer',
  'layers.addFolder': 'Add folder',
  'layers.importImage': 'Import reference image',
  'layers.lockLayer': 'Lock layer',
  'layers.unlockLayer': 'Unlock layer',
  'layers.ownerLock': 'Lock layer for others (owner)',
  'layers.ownerUnlock': 'Unlock layer for others (owner)',
  'layers.ownerLockShort': 'Lock layer for others',
  'layers.ownerUnlockShort': 'Unlock layer for others',
  'layers.lockedByOwner': 'Locked by the project owner',
  'layers.mergeSelected': 'Merge selected',
  'layers.mergeDown': 'Merge down',
  'layers.duplicate': 'Duplicate',
  'layers.filters': 'Filters…',
  'layers.deleteSelected': 'Delete selected',
  'layers.deleteLayer': 'Delete layer',
  // (#329) Was "Clear canvas" in the room header, which is not what it ever
  // did — it clears one layer, and now says which.
  'layers.clearLayer': 'Clear layer',
  'layers.confirmClear': 'Erase everything painted on "{name}"? Other participants\' work on this layer goes too. This can be undone.',
  'layers.selectAll': 'Select all',
  'layers.deselectAll': 'Deselect all',
  'layers.selectedCount': '{n} selected',
  'layers.selectRow': 'Select this layer',
  'layers.deselectRow': 'Deselect this layer',
  'layers.dragHandle': 'Drag to reorder',
  'layers.confirmDelete': 'Delete the selected layer(s)? Any painted content on them — including content from other participants — will be lost.',
  'layers.importFailed': 'Could not import image',
  'layers.hide': 'Hide',
  'layers.show': 'Show',
  // (#557) Solo: a private filter, so the words say what you will see, not
  // what happens to the layers — nothing happens to them.
  'layers.solo': 'Show only this layer',
  'layers.soloSelected': 'Show only the selected layers',
  'layers.unsolo': 'Show all layers again',
  'layers.hiddenBySolo': 'Out of view while only another layer is shown',
  'layers.lock': 'Lock',
  'layers.unlock': 'Unlock',
  'layers.backgroundLocked': 'The background is always locked',
  'layers.lockedByFolder': 'Locked by the folder it is in',
  'layers.expand': 'Expand',
  'layers.collapse': 'Collapse',
  'layers.backgroundColor': 'Choose background color',
  'layers.backgroundActions': 'Background actions',
  'layers.more': 'More',
  // Layer names travel through the operation log to every participant, so
  // these are named in whatever language the person who created the layer
  // was using — same as a project name. Shared content, not local chrome.
  'layers.backgroundName': 'Background',
  'layers.defaultLayerName': 'Layer {n}',
  'layers.defaultFolderName': 'Folder',
  'layers.mergedName': 'Merged',
  // (#449) Only the duplicated row itself is renamed this way — its children
  // keep their own names, see buildDuplicateOps.
  'layers.copyName': '{name} copy',
  'layers.referenceName': 'Reference',

  // ── editor settings panel (#174 hotkeys tab, #321 general/access tabs) ──
  'editorSettings.title': 'Settings',
  // ── (#548) room toolset ────────────────────────────────────────────────
  // Which tools a project offers. Shown on the creation form and in the
  // project's own settings — the same picker, so one vocabulary.
  'toolset.group.materials': 'Materials',
  'toolset.group.secondary': 'Working the marks',
  'toolset.group.utility': 'Utilities',
  'toolset.selected': 'Enabled: {n} of {total}',
  'toolset.enableAll': 'Enable all',
  'toolset.lastMaterial': 'At least one material has to stay — a project nobody can draw in is a closed one.',
  'toolset.hint':
    'Everyone in the project sees the same tools, you included. You can change this later in the project settings.',
  // Said when the tool in someone's hand stops being offered. Neutral about
  // who did it: the owner sees this too, and "the teacher turned it off"
  // would be a lie on their own screen.
  'toolset.withdrawn': 'That tool is no longer offered here',
  'editorSettings.tab.tools': 'Tools',

  'editorSettings.tab.general': 'General',
  'editorSettings.tab.access': 'Access',
  'editorSettings.tab.hotkeys': 'Hotkeys',
  'editorSettings.tab.debug': 'Debug',
  'editorSettings.unsaved': 'Unsaved changes — reloads the page.',
  'editorSettings.applyAfterSave': 'Changes apply after Save.',
  'editorSettings.pressKey': 'Press a key…',
  'editorSettings.hotkeyConflict': 'Already used by "{action}"',
  'editorSettings.hotkeyReserved': '{hotkey} belongs to the browser — it would never reach the app',
  'editorSettings.resetHotkeys': 'Reset hotkeys to defaults',

  'editorSettings.soundSection': 'Sound',
  'editorSettings.soundEnabled': 'Interface sounds',
  'editorSettings.soundEnabledHint': 'Graphite on paper while you draw, and the interface\'s own clicks.',
  'editorSettings.soundVolume': 'Volume',
  'editorSettings.interfaceSection': 'Interface',
  'editorSettings.minimalUi': 'Minimal UI',
  'editorSettings.minimalUiHint': 'A tap on the canvas hides the panels so only the drawing is left; tap again to bring them back. A stylus stroke never triggers it.',
  'editorSettings.minimalUiTap': 'Hide panels',
  'editorSettings.minimalUiTapHint': 'A double tap is much harder to trigger by accident with the hand resting on the tablet.',
  'editorSettings.minimalUiTap.single': 'Single tap',
  'editorSettings.minimalUiTap.double': 'Double tap',
  'editorSettings.floatingPanel': 'Floating panel',
  'editorSettings.floatingPanelHint': 'A movable cluster with undo/redo, the current tool and the eraser.',
  'editorSettings.floatingPanel.always': 'Always',
  'editorSettings.floatingPanel.minimal': 'Min. UI',
  'editorSettings.floatingPanel.never': 'Never',

  // -- pen pressure calibration (#475) --------------------------------------
  // What a stylus reports is already shaped by its driver before the browser
  // sees it, so "press harder" can mean very different numbers on two
  // identical tablets. These strings walk someone through measuring their own.
  'editorSettings.tab.stylus': 'Pen',
  'pressure.rangeSection': 'Pen calibration',
  'pressure.notCalibrated': 'Not calibrated',
  'pressure.rangeValue': 'Calibrated: {min} to {max}',
  'pressure.rangeHint': 'If a firm press still draws a faint line, your pen reports only part of its range. Measuring it takes two strokes.',
  'pressure.calibrate': 'Calibrate\u2026',
  'pressure.recalibrate': 'Measure again\u2026',
  'pressure.resetRange': 'Reset',
  'pressure.reported': 'Pen reports',
  'pressure.curveEditShort': 'Tap the curve to adjust pressure',
  'pressure.curveSection': 'Pressure response',
  'pressure.curve': 'Pressure response curve',
  'pressure.curveHint': 'How quickly the mark builds as you press. There is no right answer here \u2014 it depends on your grip and your hand.',
  'pressure.curveEditHint': 'Tap the graph to add a point, drag to shape it, drag a point off the graph to remove it.',
  'pressure.axisLight': 'Light press',
  'pressure.axisFirm': 'Firm press',
  'pressure.preset.softer': 'Softer',
  'pressure.preset.linear': 'Linear',
  'pressure.preset.firmer': 'Firmer',
  'pressure.wizard.step': 'Step {n} of 2',
  'pressure.wizard.lightPrompt': 'Draw a line with the lightest press you actually use.',
  'pressure.wizard.firmPrompt': 'Now a line with a firm press you can hold comfortably \u2014 not the hardest you can push.',
  'pressure.wizard.penOnly': 'Use the pen: a mouse has no pressure to measure.',
  'pressure.wizard.found': 'Measured. Your pen\u2019s working range will now cover the full response.',
  'pressure.wizard.foundLowCeiling': 'Found it: even a firm press never reaches the top of what your pen can report, which is why the line came out faint. Calibration fixes exactly this.',
  'pressure.wizard.lightLevel': 'Light press',
  'pressure.wizard.firmLevel': 'Firm press',
  'pressure.wizard.observedMax': 'Highest seen',
  'pressure.wizard.before': 'Now',
  'pressure.wizard.after': 'Calibrated',
  'pressure.wizard.again': 'Start over',
  'pressure.wizard.apply': 'Apply',
  'pressure.wizard.noRange': 'Both strokes came out at the same pressure. Either the pen reports none at all, or the two presses were the same \u2014 try again with a clearer difference.',
  'pressure.wizard.reversed': 'The second stroke was lighter than the first. The light one comes first, the firm one second.',
  'pressure.wizard.tooShort': 'That stroke was too short to measure. Draw a line across the strip, not a dot.',

  'hotkey.group.history': 'History',
  'hotkey.group.tools': 'Drawing tools',
  'hotkey.group.brush': 'Brush settings',
  'hotkey.group.canvas': 'Canvas and navigation',
  'hotkey.undo': 'Undo',
  'hotkey.redo': 'Redo',
  'hotkey.toggleEraser': 'Toggle eraser / pencil',
  'hotkey.eraseThroughLayers': 'Eraser: through layers',
  'hotkey.toggleSmudge': 'Toggle smudge / pencil',
  'hotkey.toggleCharcoal': 'Toggle charcoal / pencil',
  'hotkey.toggleLiner': 'Toggle liner / pencil',
  'hotkey.toggleMarker': 'Toggle marker / pencil',
  'hotkey.toggleBrushPen': 'Toggle brush pen / pencil',
  'hotkey.toggleDigitalBrush': 'Toggle digital brush / pencil',
  'hotkey.toggleEyedropper': 'Toggle eyedropper',
  'hotkey.toggleRuler': 'Toggle ruler',
  'hotkey.toggleTransform': 'Toggle transform',
  'hotkey.toggleSelection': 'Toggle select',
  'hotkey.toggleGrid': 'Toggle grid tool',
  'hotkey.resetRotation': 'Reset rotation to 0°',
  'hotkey.toggleHand': 'Toggle hand tool',
  'hotkey.decreaseSize': 'Decrease brush size',
  'hotkey.increaseSize': 'Increase brush size',
  'hotkey.rotateCCW': 'Rotate view −15°',
  'hotkey.rotateCW': 'Rotate view +15°',
  'hotkey.gradeHarder': 'Harder pencil grade (towards 6H)',
  'hotkey.gradeSofter': 'Softer pencil grade (towards 6B)',
  'hotkey.zoomIn': 'Zoom in',
  'hotkey.zoomOut': 'Zoom out',
  'hotkey.toggleMinimalUi': 'Toggle minimal UI',
  'hotkey.zoomReset': 'Zoom to 100%',

  // ── layer filters (#574) ──
  'filter.title': 'Filter',
  'filter.kind.gaussian_blur': 'Gaussian blur',
  'filter.kind.motion_blur': 'Motion blur',
  'filter.kind.hsl': 'Hue / Saturation',
  'filter.kind.curves': 'Curves',
  'filter.kind.color_balance': 'Color balance',
  'filter.radius': 'Radius',
  'filter.angle': 'Angle',
  'filter.distance': 'Distance',
  'filter.hue': 'Hue',
  'filter.saturation': 'Saturation',
  'filter.lightness': 'Lightness',
  'filter.channel': 'Channel',
  'filter.channel.value': 'Value',
  'filter.channel.red': 'Red',
  'filter.channel.green': 'Green',
  'filter.channel.blue': 'Blue',
  'filter.range': 'Tonal range',
  'filter.range.shadows': 'Shadows',
  'filter.range.midtones': 'Midtones',
  'filter.range.highlights': 'Highlights',
  'filter.cyanRed': 'Cyan — Red',
  'filter.magentaGreen': 'Magenta — Green',
  'filter.yellowBlue': 'Yellow — Blue',
  'filter.preserveLuminosity': 'Preserve luminosity',
  'filter.preview': 'Preview',
  'filter.apply': 'Apply',
  'filter.reset': 'Reset',
  'filter.curveHint': 'Click the curve to add a point, drag a point off the graph to remove it.',
  'filter.working': 'Calculating…',
  'filter.layer': 'Layer: {name}',
} satisfies Record<string, Message>

export type TranslationKey = keyof typeof en

/** Every other locale's shape: exactly English's key set, and — per key —
 *  either a plain string or a plural-form set, matching whichever English
 *  used. TypeScript rejects a missing key, a stray key, and a plural entry
 *  written as a bare string, all at `npm run typecheck` time. */
export type Dictionary = {
  [K in TranslationKey]: (typeof en)[K] extends string ? string : PluralForms
}
