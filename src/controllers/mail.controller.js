export async function mail(req, res, next) {
  try {
    const { name, email, message } = req.body ?? {};
    console.log("Received mail request:", { name, email, message });
    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof message !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !message.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({
        success: false,
        message: "Invalid email address",
      });
    }

    const mailScriptUrl =
      process.env.MAIL_SCRIPT_URL;

    if (!mailScriptUrl) {
      return res.status(503).json({
        success: false,
        message: "Mail service is not configured",
      });
    }

    const response = await fetch(mailScriptUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: name.trim(),
        email: email.trim(),
        message: message.trim(),
      }),
      redirect: "follow",
    });

    const contentType = response.headers.get("content-type") || "";
    let result;

    if (contentType.includes("application/json")) {
      result = await response.json();
    } else {
      result = { success: response.ok };
    }

    if (!response.ok || result?.success === false) {
      return res.status(response.ok ? 502 : response.status).json({
        success: false,
        message: result?.error || result?.message || "Failed to send message",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Message sent successfully",
    });
  } catch (error) {
    return next(error);
  }
}