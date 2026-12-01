// Réponses du tableau Word regroupées par libellé, dans l’ordre des questions.
(() => {
  const a = (text, ...serviceIds) => ({ text, serviceIds });

  window.QUIZ_QUESTIONS = [
    {
      question: "Quel logiciel métier te vend du rêve ?",
      answers: [
        a("Domino", 'animation-education'),
        a("Titan", 'social'),
        a("Quel quoi ??", 'police-municipale', 'pas-fait-pour-la-mairie'),
        a("Mainti4", 'services-techniques'),
        a("3D Ouest", 'conseil-population'),
        a("Kolok, E-delib, PhaseWeb, trop dur de choisir, je les adore tous !", 'administration'),
      ],
    },
    {
      question: "Si tu avais le choix, tu ne travaillerais que...",
      answers: [
        a("En extérieur", 'animation-education', 'police-municipale', 'services-techniques'),
        a("En intérieur", 'social', 'conseil-population', 'administration'),
        a("Depuis mon canapé", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Quel est le meilleur moyen de te contacter ?",
      answers: [
        a("WhatsApp", 'animation-education'),
        a("Sur un fixe", 'social', 'conseil-population'),
        a("Sur ton portable", 'police-municipale'),
        a("En te croisant quelque part", 'services-techniques'),
        a("Par mail", 'administration'),
        a("Par fax, pigeon voyageur, MSN", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Côté vestimentaire, tu privilégies plutôt un style...",
      answers: [
        a("Décontracté : jogging et sweat", 'animation-education'),
        a("Blouse et pantalon large", 'social'),
        a("Total look bleu", 'police-municipale'),
        a("Couleurs flashy", 'services-techniques'),
        a("Formel : blazer, chemise", 'conseil-population', 'administration'),
        a("Pyjama pilou pilou", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Dans quelles chaussures te sens-tu le plus à l’aise ?",
      answers: [
        a("Des baskets", 'animation-education'),
        a("Des crocs", 'social'),
        a("Des chaussures de randonnée", 'police-municipale', 'services-techniques'),
        a("Des souliers ou bottines", 'conseil-population', 'administration'),
        a("Pieds nus", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Avec qui préfères-tu passer ta journée ?",
      answers: [
        a("Des enfants", 'animation-education'),
        a("Des personnes âgées", 'social'),
        a("Ta titine", 'police-municipale'),
        a("Tes collègues", 'services-techniques', 'administration'),
        a("Des habitants", 'conseil-population'),
        a("Toi-même", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Comment réagis-tu en cas de situation conflictuelle ?",
      answers: [
        a("Tu pars bouder dans ton coin", 'animation-education'),
        a("Calme façon passif agressif", 'social', 'conseil-population'),
        a("Tu mets un PV", 'police-municipale'),
        a("Tu râles", 'services-techniques'),
        a("Tu te mets en télétravail", 'administration'),
        a("Coup de boule !", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Lequel de ces objets emporterais-tu sur une île déserte ?",
      answers: [
        a("Un Posca pailleté", 'animation-education'),
        a("Un pèse-personne à roulettes", 'social'),
        a("Une caméra piéton", 'police-municipale'),
        a("Une tondeuse à gazon", 'services-techniques'),
        a("Un toner d'imprimante", 'conseil-population'),
        a("Un bureau relevable", 'administration'),
        a("Des vivres", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Avec quel véhicule pars tu en vacances ?",
      answers: [
        a("Un minibus", 'animation-education', 'conseil-population'),
        a("Un minibus PMR", 'social'),
        a("Un SUV", 'police-municipale', 'pas-fait-pour-la-mairie'),
        a("La mini-pelle Kubota KX41-2 V", 'services-techniques'),
        a("Un Kangoo", 'administration'),
      ],
    },
    {
      question: "Tu es plutôt...",
      answers: [
        a("No limit", 'animation-education'),
        a("De la journée", 'social', 'conseil-population', 'administration'),
        a("Du matin", 'police-municipale', 'services-techniques'),
        a("Du monde de la nuit", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Quel est ton repas favori ?",
      answers: [
        a("Le goûter", 'animation-education'),
        a("Le souper", 'social'),
        a("Le café", 'police-municipale'),
        a("Le p'tit déj", 'services-techniques'),
        a("Le déjeuner", 'conseil-population', 'administration'),
        a("L'apéro", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Pendant votre pause déjeuner, vous préférez...",
      answers: [
        a("Faire un jeu de société... et commérer", 'animation-education'),
        a("Regarder les infos... et commérer", 'social'),
        a("Faire du sport... et commérer", 'police-municipale'),
        a("Tirer ou pointer... et commérer", 'services-techniques'),
        a("Parler boulot... et commérer", 'conseil-population', 'administration'),
        a("Faire la sieste", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Si tu étais un animal ?",
      answers: [
        a("Une loutre", 'animation-education'),
        a("Un berger australien", 'social'),
        a("Un guépard", 'police-municipale'),
        a("Un castor", 'services-techniques'),
        a("Un hibou", 'conseil-population'),
        a("Un poisson rouge", 'administration'),
        a("Un paresseux", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Tu préfères être",
      answers: [
        a("En mouvement", 'animation-education', 'social'),
        a("En voiture", 'police-municipale'),
        a("Debout", 'services-techniques'),
        a("Assis", 'conseil-population', 'administration'),
        a("Sur un sofa", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Quel est ton rapport à la règle ?",
      answers: [
        a("Tu fais preuve de souplesse", 'animation-education', 'social'),
        a("Tu aimes rappeler aux autres qu’elle existe", 'police-municipale', 'conseil-population'),
        a("Ça sert à tracer des traits", 'services-techniques', 'pas-fait-pour-la-mairie'),
        a("Tu le appliques à la lettre", 'administration'),
      ],
    },
    {
      question: "La transversalité, ça t’inspire quoi ?",
      answers: [
        a("Seul on va plus vite, ensemble on va plus loin", 'animation-education'),
        a("La débrouille, l'entraide", 'social'),
        a("L'occasion de refiler une tâche à un autre service", 'police-municipale'),
        a("Des réunions supplémentaires à caler", 'services-techniques'),
        a("Pas mal si les tâches sont bien réparties", 'conseil-population', 'administration'),
        a("Je connais bien, j'ai fait de la gym au collège", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Quel proverbe guide ta vie ?",
      answers: [
        a("“Trop bon trop con”", 'animation-education'),
        a("\"L'espoir fait vivre\"", 'social'),
        a("“Qui peut le plus peut le moins”", 'police-municipale'),
        a("\"Le travail c'est la santé, ne rien faire c'est la conserver\"", 'services-techniques'),
        a("“A chaque jour suffit sa peine\"", 'conseil-population'),
        a("“ On n’est jamais mieux servis que par soi-même”", 'administration'),
        a("\"Sea, sex and sun\"", 'pas-fait-pour-la-mairie'),
      ],
    },
  ];
})();
