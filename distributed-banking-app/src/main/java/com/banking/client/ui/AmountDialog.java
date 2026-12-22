package com.banking.client.ui;

import com.banking.shared.Money;

import javax.swing.*;
import java.awt.*;
import java.math.BigDecimal;

public class AmountDialog extends JDialog {
    private JTextField amountField;
    private BigDecimal result;

    private AmountDialog(Window owner, String title, String prompt, BigDecimal initial) {
        super(owner, title, ModalityType.APPLICATION_MODAL);
        setSize(360, 200);
        setLocationRelativeTo(owner);
        setResizable(false);

        JPanel root = new JPanel(new BorderLayout(0, 12));
        root.setBorder(BorderFactory.createEmptyBorder(20, 20, 16, 20));
        root.setBackground(UiTheme.CARD);

        JLabel label = new JLabel(prompt);
        label.setFont(UiTheme.font(14, Font.BOLD));
        label.setForeground(UiTheme.TEXT);
        root.add(label, BorderLayout.NORTH);

        amountField = new JTextField(initial == null ? "" : Money.format(initial));
        amountField.setFont(UiTheme.font(18, Font.PLAIN));
        amountField.setHorizontalAlignment(JTextField.RIGHT);
        amountField.setPreferredSize(new Dimension(240, 44));
        root.add(amountField, BorderLayout.CENTER);

        JPanel buttons = new JPanel(new FlowLayout(FlowLayout.RIGHT, 8, 0));
        buttons.setOpaque(false);
        JButton cancel = new JButton("Cancel");
        JButton ok = new JButton("Confirm");
        cancel.addActionListener(e -> { result = null; dispose(); });
        ok.addActionListener(e -> onOk());
        buttons.add(cancel);
        buttons.add(ok);
        root.add(buttons, BorderLayout.SOUTH);

        setContentPane(root);
        getRootPane().setDefaultButton(ok);
        SwingUtilities.invokeLater(amountField::requestFocusInWindow);
    }

    private void onOk() {
        try {
            BigDecimal v = Money.parse(amountField.getText());
            if (!Money.isPositive(v)) {
                throw new IllegalArgumentException("Amount must be at least 0.01.");
            }
            result = v;
            dispose();
        } catch (Exception ex) {
            JOptionPane.showMessageDialog(this,
                    ex.getMessage() == null ? "Invalid amount" : ex.getMessage(),
                    "Invalid amount", JOptionPane.WARNING_MESSAGE);
            amountField.requestFocusInWindow();
            amountField.selectAll();
        }
    }

    public static BigDecimal ask(Component parent, String title, String prompt, BigDecimal initial) {
        Window w = parent instanceof Window win
                ? win : (parent == null ? null : SwingUtilities.getWindowAncestor(parent));
        AmountDialog d = new AmountDialog(w, title, prompt, initial);
        d.setVisible(true);
        return d.result;
    }
}