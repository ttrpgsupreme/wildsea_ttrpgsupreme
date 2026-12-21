export const renderDialog = async (
  title,
  handler,
  data = {},
  template = 'systems/wildsea/templates/dialogs/simple.hbs',
) => {
  const content = await foundry.applications.handlebars.renderTemplate(template, data)
  const result = await foundry.applications.api.DialogV2.wait({
    window: { title },
    content,
    buttons: [
      {
        action: 'submit',
        label: 'wildsea.submit',
        icon: 'fa-solid fa-check',
        default: true,
        callback: (_event, button) => handler(button.form),
      },
      {
        action: 'cancel',
        label: 'wildsea.cancel',
        icon: 'fa-solid fa-times',
        callback: () => ({ cancelled: true }),
      },
    ],
  })
  return result ?? { cancelled: true }
}
