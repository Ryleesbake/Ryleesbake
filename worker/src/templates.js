// The two student emails, as designed for Rylee's Gmail. Edit wording here.
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const page = (body) => `<!doctype html><html lang="en"><body style="margin:0;background-color:#f6f1eb">${body}</body></html>`;

// "A small favor?" goes out the day after class.
export const reviewHtml = (v) => page(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f1eb" style="background-color:#f6f1eb"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td align="center" style="padding:4px 0 20px"><a href="https://ryleesbake.com"><img src="https://ryleesbake.com/assets/img/logo-400.png" width="132" height="132" alt="Rylee's Bake" style="display:block;border:0;width:132px;height:132px"></a></td></tr>
<tr><td bgcolor="#fffdf9" style="background-color:#fffdf9;border:1px solid #e3d6ca;border-radius:18px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td><img src="https://ryleesbake.com/assets/img/email-spread.jpg" width="598" alt="Sourdough loaves and appetizers set out for class" style="display:block;border:0;width:100%;height:auto;border-radius:17px 17px 0 0"></td></tr>
<tr><td style="padding:32px 28px 30px">
<h1 style="margin:0 0 20px;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:42px;line-height:1.08;font-weight:600;color:#2e2420">May I ask <em style="color:#945232;font-weight:500">a small favor?</em></h1>
<p style="margin:0 0 16px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:#2e2420;">Hi ${esc(v.first)},</p>
<p style="margin:0 0 16px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:#2e2420;">Thank you for baking with me! When a neighbor wants to learn to bake, reviews help them find me.</p>
<p style="margin:0 0 16px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:#2e2420;margin-bottom:24px;">If you have two minutes, would you share your honest experience from class? What you learned, or how your first loaf turned out, is really helpful to someone deciding whether to come.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:12px"><tr><td align="center" bgcolor="#945232" style="background-color:#945232;border:2px solid #945232;border-radius:999px"><a href="https://g.page/r/CZGrPC1GCspSEBM/review" style="display:block;padding:14px 20px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none">Review on Google</a></td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:12px"><tr><td align="center" bgcolor="#fffdf9" style="background-color:#fffdf9;border:2px solid #945232;border-radius:999px"><a href="https://www.facebook.com/profile.php?id=61573125724592&amp;sk=reviews" style="display:block;padding:14px 20px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;font-weight:bold;color:#77401f;text-decoration:none">Review on Facebook</a></td></tr></table>
<p style="margin:0 0 16px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:#2e2420;margin-top:20px;margin-bottom:22px;">If you only have time for one, Google helps the most right now. Thank you so much. It means a lot to our little business.</p>
<p style="margin:0;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:28px;line-height:1.2;font-style:italic;color:#945232">Happy baking, Rylee</p>
</td></tr></table></td></tr>
<tr><td align="center" style="padding:26px 16px 8px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#65554c"><a href="https://ryleesbake.com" style="color:#77401f;font-weight:bold">ryleesbake.com</a> &nbsp;|&nbsp; <a href="https://www.facebook.com/profile.php?id=61573125724592" style="color:#77401f;font-weight:bold">Facebook</a><br>Rylee's Bake, ${esc(v.mail)}<br>You're getting this because you took a class with me. <a href="${esc(v.stop)}" style="color:#77401f">Stop class emails</a></td></tr>
</table></td></tr></table>`);

// "Come bake with me again?" invites 101 students to a 201 date.
export const inviteHtml = (v) => page(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f1eb" style="background-color:#f6f1eb"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td align="center" style="padding:4px 0 20px"><a href="https://ryleesbake.com"><img src="https://ryleesbake.com/assets/img/logo-400.png" width="132" height="132" alt="Rylee's Bake" style="display:block;border:0;width:132px;height:132px"></a></td></tr>
<tr><td bgcolor="#fffdf9" style="background-color:#fffdf9;border:1px solid #e3d6ca;border-radius:18px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td><img src="https://ryleesbake.com/assets/img/email-loaf.jpg" width="598" alt="A golden, deeply scored sourdough loaf" style="display:block;border:0;width:100%;height:auto;border-radius:17px 17px 0 0"></td></tr>
<tr><td style="padding:32px 28px 8px">
<h1 style="margin:0 0 20px;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:42px;line-height:1.08;font-weight:600;color:#2e2420">Come bake <em style="color:#945232;font-weight:500">with me again</em></h1>
<p style="margin:0 0 16px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:#2e2420;">Hi ${esc(v.first)},</p>
<p style="margin:0 0 16px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:#2e2420;">Thank you again for spending time in my kitchen. I hope your starter is bubbling and there's been plenty of warm bread on your table!</p>
<p style="margin:0 0 16px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:#2e2420;margin-bottom:24px;">If you're ready for more, I'd love to have you back for Sourdough 201. It's all about putting your starter and discard to work.</p>
</td></tr>
<tr><td style="padding:0 28px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f1eb" style="background-color:#f6f1eb;border-radius:14px"><tr><td style="padding:24px 22px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="64" valign="top"><table role="presentation" width="64" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #945232;border-radius:10px;overflow:hidden"><tr><td align="center" bgcolor="#945232" style="background-color:#945232;padding:4px 0;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:13px;font-weight:bold;color:#ffffff;border-radius:9px 9px 0 0">${esc(v.month)}</td></tr><tr><td align="center" bgcolor="#fffdf9" style="background-color:#fffdf9;padding:4px 0 6px;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:30px;line-height:1.1;font-weight:600;color:#2e2420;border-radius:0 0 9px 9px">${v.dayNum}</td></tr></table></td>
<td style="padding-left:16px" valign="middle"><h2 style="margin:0 0 4px;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:28px;line-height:1.1;font-weight:600;color:#2e2420">Sourdough 201</h2><p style="margin:0;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.45;color:#65554c">${esc(v.day)}<br>${esc(v.time)}, $${v.price}</p></td>
</tr></table>
<p style="margin:18px 0 6px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.55;color:#2e2420"><strong>We'll make:</strong> pretzel bites, cinnamon rolls and pizza dough</p>
<p style="margin:0 0 22px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.55;color:#2e2420"><strong>You bring:</strong> your active starter, mixing bowl and tea towel</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#945232" style="background-color:#945232;border-radius:999px"><a href="${v.link}" style="display:block;padding:15px 20px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none">Save my spot</a></td></tr></table>
${v.others}
</td></tr></table></td></tr>
<tr><td style="padding:0 28px 30px">
<h2 style="margin:0 0 10px;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:28px;line-height:1.15;font-weight:600;color:#2e2420">What have you been baking?</h2>
<p style="margin:0 0 16px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.6;color:#2e2420;">Hit reply and send me a photo of your latest loaf, even the wonky ones. I'd love to see it!</p>
<p style="margin:0;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:28px;line-height:1.2;font-style:italic;color:#945232">Happy baking, Rylee</p>
</td></tr></table></td></tr>
<tr><td align="center" style="padding:26px 16px 8px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#65554c"><a href="https://ryleesbake.com" style="color:#77401f;font-weight:bold">ryleesbake.com</a> &nbsp;|&nbsp; <a href="https://www.facebook.com/profile.php?id=61573125724592" style="color:#77401f;font-weight:bold">Facebook</a><br>Rylee's Bake, ${esc(v.mail)}<br>You're getting this because you took a class with me. <a href="${esc(v.stop)}" style="color:#77401f">Stop class emails</a></td></tr>
</table></td></tr></table>`);
