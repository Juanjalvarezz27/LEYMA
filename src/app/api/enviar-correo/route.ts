import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  try {
    // Validar sesión activa antes de permitir envíos SMTP
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "No autorizado. Inicie sesión." }, { status: 401 });
    }

    const emailUser = process.env.EMAIL_USER?.trim();
    const emailPass = process.env.EMAIL_PASS?.replace(/\s+/g, "");

    if (!emailUser || !emailPass) {
      return NextResponse.json(
        { error: "Servicio de correo no configurado en el servidor (EMAIL_USER/EMAIL_PASS)." },
        { status: 503 }
      );
    }

    const { email, subject, message, fileName, pdfBase64 } = await request.json();

    if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
      return NextResponse.json({ error: "Dirección de correo inválida." }, { status: 400 });
    }

    if (!pdfBase64 || typeof pdfBase64 !== "string") {
      return NextResponse.json({ error: "Falta el archivo PDF adjunto." }, { status: 400 });
    }

    // Configurar transporter SMTP con contraseña de aplicación sin espacios
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: emailUser,
        pass: emailPass,
      },
    });

    const safeFileName = (typeof fileName === "string" ? fileName : "Documento.pdf").replace(/[^\w.\-#]/g, "_");

    const mailOptions = {
      from: `"Laboratorio LEYMA C.A." <${emailUser}>`,
      to: email.trim(),
      subject: subject || "Documento de Laboratorio LEYMA C.A.",
      text: message || "Adjunto se encuentra su documento.",
      attachments: [
        {
          filename: safeFileName,
          content: pdfBase64,
          encoding: "base64",
          contentType: "application/pdf",
        },
      ],
    };

    await transporter.sendMail(mailOptions);

    return NextResponse.json({ success: true, message: "Correo enviado exitosamente." });
  } catch (error: unknown) {
    console.error("Error al enviar correo:", error);
    const smtpError = error as { code?: string; responseCode?: number } | null;

    if (smtpError?.code === "EAUTH" || smtpError?.responseCode === 535) {
      return NextResponse.json(
        { error: "Error de autenticación SMTP: verifique EMAIL_USER y la contraseña de aplicación de Gmail." },
        { status: 502 }
      );
    }

    if (smtpError?.code === "ECONNECTION" || smtpError?.code === "ETIMEDOUT") {
      return NextResponse.json(
        { error: "No se pudo conectar con el servidor de correo. Intente nuevamente." },
        { status: 504 }
      );
    }

    return NextResponse.json({ error: "Error interno al enviar el correo." }, { status: 500 });
  }
}
