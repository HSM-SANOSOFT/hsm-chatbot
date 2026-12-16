import type { GreeterDefinition } from './definition.js';

// Literal copy and interim routing from docs/botpress/greeter-source.md, sections 2–7.
const final = ' Para agilizar tu atención, por favor indícanos tu número de cédula y correo electrónico.';
const team = {
  general: 'Esta conversación será transferida al equipo de información general. Un asesor te ayudará con lo que necesites.',
  ventas: 'Un asesor del equipo de ventas atenderá tu requerimiento y te guiará en el proceso de contratación de servicios.',
  atencion_cliente: 'Un asesor especializado en atención al cliente te atenderá para registrar tu queja o sugerencia.',
};
const origin = {
  cotizacion: 'Solicitaste una cotización. Por favor, proporciona los detalles del servicio que deseas para poder brindarte un estimado. ',
  citas: 'Estás solicitando una cita médica. Recuerda tener a mano tu número de cédula y especificar el área o especialidad de tu interés. ',
  documentos: 'Necesitas ayuda con documentos. Por favor, detalla qué documento deseas consultar, subir o modificar. ',
  info: 'Has ingresado al módulo de información general. Este módulo aún está en desarrollo, pero en breve un asesor te asistirá con lo que necesites. ',
  promociones: 'Estás consultando sobre promociones. Cuéntanos cuál promoción te interesa o qué servicio deseas cotizar. ',
  quejas: 'Has indicado que deseas presentar una queja o sugerencia. Por favor, proporciona los detalles para que podamos gestionarla adecuadamente. ',
  extra: 'Tu consulta será derivada al equipo correspondiente para una atención personalizada. ',
};
const action = (source: keyof typeof origin, destination: keyof typeof team) => ({
  handoff: destination,
  text: origin[source] + team[destination] + final,
});

export const santiGreeter = {
  id: 'greeter',
  greeting: '¡Hola! Soy Santi, tu asistente virtual en el Hospital Santamaría, estoy aquí para ayudarte!',
  menu: { source: 'gateway', fallback: [
    { order: 1, title: 'Cotizaciones', keyword: 'COTIZACIONES' },
    { order: 2, title: 'Citas Medicas', keyword: 'CITAS MEDICAS' },
    { order: 3, title: 'Recetas', keyword: 'RECETAS' },
    { order: 4, title: 'Certificados', keyword: 'CERTIFICADOS' },
    { order: 5, title: 'Resultados', keyword: 'RESULTADOS' },
    { order: 6, title: 'Derivaciones', keyword: 'DERIVACIONES' },
    { order: 7, title: 'Quejas', keyword: 'QUEJAS' },
  ] },
  classifyFirstMessage: true,
  classificationLabels: ['COTIZACIONES', 'CITAS MEDICAS', 'RECETAS', 'CERTIFICADOS', 'RESULTADOS', 'DERIVACIONES', 'INFORMACION', 'PROMOCIONES', 'QUEJAS', 'ASESOR', 'SALUDO'],
  threshold: 0.8,
  options: {
    COTIZACIONES: action('cotizacion', 'ventas'),
    'CITAS MEDICAS': action('citas', 'general'),
    RECETAS: action('documentos', 'general'),
    CERTIFICADOS: action('documentos', 'general'),
    RESULTADOS: action('documentos', 'general'),
    DERIVACIONES: action('documentos', 'general'),
    INFORMACION: action('info', 'general'),
    PROMOCIONES: action('promociones', 'ventas'),
    QUEJAS: action('quejas', 'atencion_cliente'),
  },
  advisor: action('extra', 'general'),
  closing: 'Conoce todas las promociones que tenemos para ti aquí: https://hospitalsantamaria.com.ec/promociones/\n\nAgradecemos tu confianza. No olvides guardarnos en tus contactos: +593980892296. Así podremos ayudarte fácilmente cuando lo necesites.',
} satisfies GreeterDefinition;
