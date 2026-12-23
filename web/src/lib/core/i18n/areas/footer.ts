import { grouped } from '../../format.ts';

export const en = {
  referenceColophon: (name: string) => `${name} · reference data`,
  colophon: (name: string, individual: boolean) =>
    `${name} · ${individual ? 'one individual’s MRI reconstruction' : 'averaged reference template'}`,
  // After the reader's scan's name.
  scanColophon: 'processed in this browser; not for diagnosis',
  statementAlone: 'Not clinical anatomy',
  provenance: 'Provenance',
  feedback: 'Feedback',
  feedbackName: 'Your name (optional)',
  feedbackEmail: 'Your email (optional)',
  feedbackEmailNote: 'Sent only to Planum’s maintainer, with your message, for a reply.',
  feedbackEmailInvalid: 'Enter one address, such as name@example.org, or leave this empty.',
  feedbackMessage: 'Your feedback',
  feedbackMessageEmpty: 'Write your feedback before sending.',
  feedbackNote: 'Sent with the link to the view on screen.',
  feedbackDevice: 'Include device details',
  feedbackDeviceNote:
    'Your browser, graphics card and window size. They help reproduce a display problem.',
  feedbackSend: 'Send',
  feedbackSending: 'Sending…',
  feedbackSent: 'Thank you, your feedback was sent.',
  feedbackDraftKept: 'Your previous message was sent. Your edits are still in the form.',
  contact: 'Contact',
  contactNote: 'For a collaboration or anything else, write to',
  contactWrite: 'Write an email',
  // Each is followed by the address, which is its own copy button (FeedbackForm).
  feedbackFailed: {
    invalid: 'The feedback server refused this message. You can send it by email to',
    tooLarge:
      'The message is too long for the feedback server. Shorten it and try again, or write to',
    rateLimited: (seconds: number | null) =>
      `Too many messages were sent from this connection. Try again ${seconds === null ? 'later' : `in ${grouped(seconds)} ${seconds === 1 ? 'second' : 'seconds'}`}, or write to`,
    relay: 'The feedback server could not pass the message on. Try again later, or write to',
    timeout:
      'The feedback server did not answer in time, so the message may not have arrived. Check the connection and try again, or write to',
    offline:
      'This device is offline, so nothing was sent. Try again once it is connected, or write to',
    network:
      'The feedback server could not be reached. Check the connection and try again, or write to',
  },
  close: 'Close',
  kind: (individual: boolean): string =>
    individual ? 'One individual’s MRI reconstruction' : 'Averaged reference template',
};

export const fr: typeof en = {
  referenceColophon: (name: string) => `${name} · données de référence`,
  colophon: (name: string, individual: boolean) =>
    `${name} · ${individual ? 'reconstruction IRM d’un individu' : 'gabarit de référence moyenné'}`,
  scanColophon: 'traitée dans ce navigateur\u202f; pas pour le diagnostic',
  statementAlone: 'Pas une anatomie clinique',
  provenance: 'Provenance',
  feedback: 'Commentaires',
  feedbackName: 'Votre nom (facultatif)',
  feedbackEmail: 'Votre courriel (facultatif)',
  feedbackEmailNote:
    'Transmis uniquement au responsable de Planum, avec votre message, pour vous répondre.',
  feedbackEmailInvalid:
    'Saisissez une seule adresse, comme nom@example.org, ou laissez ce champ vide.',
  feedbackMessage: 'Vos commentaires',
  feedbackMessageEmpty: 'Écrivez vos commentaires avant d’envoyer.',
  feedbackNote: 'Envoyés avec le lien de la vue à l’écran.',
  feedbackDevice: 'Joindre les détails de l’appareil',
  feedbackDeviceNote:
    'Votre navigateur, votre carte graphique et la taille de la fenêtre. Ils aident à reproduire un problème d’affichage.',
  feedbackSend: 'Envoyer',
  feedbackSending: 'Envoi…',
  feedbackSent: 'Merci, vos commentaires ont été envoyés.',
  feedbackDraftKept:
    'Votre message précédent a été envoyé. Vos modifications restent dans le formulaire.',
  contact: 'Contact',
  contactNote: 'Pour une collaboration ou toute autre demande, écrivez à',
  contactWrite: 'Écrire un courriel',
  feedbackFailed: {
    invalid: 'Le serveur de commentaires a refusé ce message. Vous pouvez l’envoyer par courriel à',
    tooLarge:
      'Le message est trop long pour le serveur de commentaires. Raccourcissez-le et réessayez, ou écrivez à',
    rateLimited: (seconds: number | null) =>
      `Trop de messages ont été envoyés depuis cette connexion. Réessayez ${seconds === null ? 'plus tard' : `dans ${grouped(seconds)} ${seconds < 2 ? 'seconde' : 'secondes'}`}, ou écrivez à`,
    relay:
      'Le serveur de commentaires n’a pas pu transmettre le message. Réessayez plus tard, ou écrivez à',
    timeout:
      'Le serveur de commentaires n’a pas répondu à temps\u202f; le message n’est peut-être pas arrivé. Vérifiez la connexion et réessayez, ou écrivez à',
    offline:
      'Cet appareil est hors ligne\u202f; rien n’a été envoyé. Réessayez une fois la connexion rétablie, ou écrivez à',
    network:
      'Le serveur de commentaires est injoignable. Vérifiez la connexion et réessayez, ou écrivez à',
  },
  close: 'Fermer',
  kind: (individual: boolean): string =>
    individual ? 'Reconstruction IRM d’un individu' : 'Gabarit de référence moyenné',
};
