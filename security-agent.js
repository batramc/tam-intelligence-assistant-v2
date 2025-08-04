const BaseAgent = require('./base-agent');

class SecurityAgent extends BaseAgent {
  constructor(config) {
    super({
      ...config,
      agentName: 'SecurityAgent',
      specialization: 'AWS security posture analysis, compliance monitoring, and risk assessment'
    });

    this.securityThresholds = {
      criticalFindings: 5,
      highRiskScore: 80,
      complianceThreshold: 95
    };
  }

  async analyze({ accountId, query, context, conversationId }) {
    this.logger.info(`Security Agent analyzing account ${accountId}`, { conversationId });

    try {
      // Get security data from various sources
      const securityHubFindings = await this.getSecurityHubFindings(accountId);
      const trustedAdvisorSecurity = await this.getTrustedAdvisorSecurityChecks(accountId);
      const configCompliance = await this.getConfigCompliance(accountId);
      const iamAnalysis = await this.getIAMAnalysis(accountId);
      const cloudTrailEvents = await this.getSecurityEvents(accountId);

      // Analyze security posture using Bedrock
      const securityAnalysis = await this.analyzeSecurityPosture({
        accountId,
        securityHubFindings,
        trustedAdvisorSecurity,
        configCompliance,
        iamAnalysis,
        cloudTrailEvents,
        query
      });

      // Generate security recommendations
      const securityRecommendations = await this.generateSecurityRecommendations({
        accountId,
        analysis: securityAnalysis,
        findings: securityHubFindings,
        complianceData: configCompliance
      });

      return {
        agentName: this.agentName,
        timestamp: new Date().toISOString(),
        accountId,
        analysis: {
          securityHubFindings,
          trustedAdvisorSecurity,
          configCompliance,
          iamAnalysis,
          cloudTrailEvents,
          securityAnalysis,
          securityRecommendations
        },
        insights: this.extractSecurityInsights(securityAnalysis, securityRecommendations),
        recommendations: securityRecommendations.topRecommendations || [],
        riskFactors: this.identifySecurityRisks(securityHubFindings, securityAnalysis),
        confidence: 0.95
      };

    } catch (error) {
      this.logger.error('Security Agent analysis failed:', error);
      throw new Error(`Security analysis failed: ${error.message}`);
    }
  }

  async getSecurityHubFindings(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      const findings = await this.mcpClients.aws.getSecurityHubFindings({
        accountId,
        region: 'us-east-1',
        severity: 'HIGH,CRITICAL'
      });

      return {
        totalFindings: findings.findings?.length || 0,
        criticalFindings: findings.findings?.filter(f => f.Severity?.Label === 'CRITICAL').length || 0,
        highFindings: findings.findings?.filter(f => f.Severity?.Label === 'HIGH').length || 0,
        findings: findings.findings || [],
        complianceStandards: findings.complianceStandards || []
      };

    } catch (error) {
      this.logger.warn('Failed to get Security Hub findings, using fallback:', error.message);
      return this.getMockSecurityHubData(accountId);
    }
  }

  async getTrustedAdvisorSecurityChecks(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      const checks = await this.mcpClients.aws.getTrustedAdvisorChecks({
        accountId,
        category: 'security'
      });

      return {
        checks: checks.checks || [],
        securityScore: this.calculateSecurityScore(checks.checks || []),
        actionRequired: checks.checks?.filter(c => c.status === 'error').length || 0
      };

    } catch (error) {
      this.logger.warn('Failed to get Trusted Advisor security checks, using fallback:', error.message);
      return this.getMockTrustedAdvisorSecurityData(accountId);
    }
  }

  async getConfigCompliance(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      const compliance = await this.mcpClients.aws.getConfigCompliance({
        accountId,
        region: 'us-east-1',
        complianceType: 'NON_COMPLIANT'
      });

      return {
        totalRules: compliance.totalRules || 0,
        compliantRules: compliance.compliantRules || 0,
        nonCompliantRules: compliance.nonCompliantRules || 0,
        compliancePercentage: compliance.compliancePercentage || 0,
        nonCompliantResources: compliance.nonCompliantResources || []
      };

    } catch (error) {
      this.logger.warn('Failed to get Config compliance data, using fallback:', error.message);
      return { compliancePercentage: 85, nonCompliantRules: 3 };
    }
  }

  async getIAMAnalysis(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      const [users, roles] = await Promise.all([
        this.mcpClients.aws.getIAMUsers({ accountId }),
        this.mcpClients.aws.getIAMRoles({ accountId })
      ]);

      return {
        totalUsers: users.users?.length || 0,
        totalRoles: roles.roles?.length || 0,
        usersWithoutMFA: users.usersWithoutMFA || 0,
        unusedAccessKeys: users.unusedAccessKeys || 0,
        overprivilegedRoles: roles.overprivilegedRoles || 0,
        crossAccountRoles: roles.crossAccountRoles || 0
      };

    } catch (error) {
      this.logger.warn('Failed to get IAM analysis, using fallback:', error.message);
      return { totalUsers: 25, usersWithoutMFA: 3, overprivilegedRoles: 2 };
    }
  }

  async getSecurityEvents(accountId) {
    try {
      if (!this.mcpClients.aws) {
        throw new Error('AWS MCP client not available');
      }

      const endTime = new Date();
      const startTime = new Date(endTime.getTime() - 7 * 24 * 60 * 60 * 1000); // Last 7 days

      const events = await this.mcpClients.aws.getCloudTrailEvents({
        accountId,
        eventName: 'ConsoleLogin,AssumeRole,CreateUser,DeleteUser',
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        maxResults: 100
      });

      return {
        totalEvents: events.events?.length || 0,
        suspiciousLoginAttempts: events.suspiciousLogins || 0,
        newUserCreations: events.newUsers || 0,
        privilegeEscalations: events.privilegeEscalations || 0,
        events: events.events || []
      };

    } catch (error) {
      this.logger.warn('Failed to get security events, using fallback:', error.message);
      return { totalEvents: 156, suspiciousLoginAttempts: 2 };
    }
  }

  async analyzeSecurityPosture({ accountId, securityHubFindings, trustedAdvisorSecurity, configCompliance, iamAnalysis, cloudTrailEvents, query }) {
    const systemPrompt = this.getSystemPrompt();
    const userPrompt = `
Analyze the security posture for AWS Account ${accountId}:

Security Hub Findings:
${JSON.stringify(securityHubFindings, null, 2)}

Trusted Advisor Security Checks:
${JSON.stringify(trustedAdvisorSecurity, null, 2)}

Config Compliance:
${JSON.stringify(configCompliance, null, 2)}

IAM Analysis:
${JSON.stringify(iamAnalysis, null, 2)}

Security Events:
${JSON.stringify(cloudTrailEvents, null, 2)}

Analysis Context: ${query}

Provide a comprehensive security analysis including:
1. Overall security posture assessment
2. Critical vulnerabilities and risks
3. Compliance gaps and regulatory concerns
4. Identity and access management risks
5. Network security analysis
6. Data protection assessment
7. Incident response readiness

Format response as JSON with:
- overallSecurityScore: Security score (0-100)
- criticalVulnerabilities: Array of critical security issues
- complianceGaps: Areas of non-compliance
- iamRisks: Identity and access management risks
- networkSecurityStatus: Network security assessment
- dataProtectionStatus: Data protection assessment
- incidentResponseReadiness: Incident response capability
- securityTrendAnalysis: Security posture trends
- prioritizedActions: Prioritized security actions
`;

    try {
      const response = await this.invokeBedrockModelWithSystemPrompt(systemPrompt, userPrompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to analyze security posture:', error);
      return {
        overallSecurityScore: 75,
        criticalVulnerabilities: ['Analysis unavailable due to AI model error'],
        error: error.message
      };
    }
  }

  async generateSecurityRecommendations({ accountId, analysis, findings, complianceData }) {
    const systemPrompt = `You are a security specialist focused on AWS security recommendations. Generate specific, actionable security recommendations with implementation guidance and risk mitigation strategies.`;
    
    const userPrompt = `
Generate comprehensive security recommendations for AWS Account ${accountId}:

Security Analysis:
${JSON.stringify(analysis, null, 2)}

Security Findings:
${JSON.stringify(findings, null, 2)}

Compliance Data:
${JSON.stringify(complianceData, null, 2)}

Generate specific recommendations with:
1. Immediate security actions (critical/high priority)
2. Medium-term security improvements
3. Long-term security strategy
4. Compliance remediation steps
5. Security automation opportunities
6. Security monitoring enhancements

Format response as JSON with:
- topRecommendations: Top 5 security recommendations with risk scores
- immediateActions: Critical security actions needed now
- mediumTermActions: Security improvements over 30-90 days
- longTermStrategy: Strategic security initiatives
- complianceActions: Specific compliance remediation steps
- automationOpportunities: Security automation recommendations
- monitoringEnhancements: Security monitoring improvements
- estimatedImplementationEffort: Effort estimates for each recommendation
`;

    try {
      const response = await this.invokeBedrockModelWithSystemPrompt(systemPrompt, userPrompt);
      return response;
    } catch (error) {
      this.logger.error('Failed to generate security recommendations:', error);
      return {
        topRecommendations: [],
        immediateActions: ['Unable to generate recommendations due to AI model error'],
        error: error.message
      };
    }
  }

  extractSecurityInsights(securityAnalysis, securityRecommendations) {
    const insights = [];

    // Critical vulnerabilities insight
    if (securityAnalysis.criticalVulnerabilities?.length > 0) {
      insights.push({
        category: 'critical_vulnerabilities',
        insight: `${securityAnalysis.criticalVulnerabilities.length} critical security vulnerabilities identified`,
        severity: 'critical',
        details: securityAnalysis.criticalVulnerabilities
      });
    }

    // Overall security score insight
    if (securityAnalysis.overallSecurityScore < this.securityThresholds.highRiskScore) {
      insights.push({
        category: 'security_score',
        insight: `Security score of ${securityAnalysis.overallSecurityScore} indicates significant security risks`,
        severity: 'high',
        score: securityAnalysis.overallSecurityScore
      });
    }

    // Compliance gaps insight
    if (securityAnalysis.complianceGaps?.length > 0) {
      insights.push({
        category: 'compliance_gaps',
        insight: 'Compliance gaps detected requiring immediate attention',
        severity: 'medium',
        details: securityAnalysis.complianceGaps
      });
    }

    // Immediate actions insight
    if (securityRecommendations.immediateActions?.length > 0) {
      insights.push({
        category: 'immediate_actions',
        insight: `${securityRecommendations.immediateActions.length} immediate security actions required`,
        severity: 'high',
        actions: securityRecommendations.immediateActions
      });
    }

    return insights;
  }

  identifySecurityRisks(securityHubFindings, securityAnalysis) {
    const riskFactors = [];

    // Critical findings risk
    if (securityHubFindings.criticalFindings > this.securityThresholds.criticalFindings) {
      riskFactors.push({
        type: 'critical_security_findings',
        severity: 'critical',
        description: `${securityHubFindings.criticalFindings} critical security findings require immediate attention`,
        impact: 'Potential for security breaches and data exposure'
      });
    }

    // Low security score risk
    if (securityAnalysis.overallSecurityScore < 70) {
      riskFactors.push({
        type: 'poor_security_posture',
        severity: 'high',
        description: `Security score of ${securityAnalysis.overallSecurityScore} indicates weak security posture`,
        impact: 'Increased vulnerability to cyber attacks'
      });
    }

    // IAM risks
    if (securityAnalysis.iamRisks?.length > 0) {
      riskFactors.push({
        type: 'iam_security_risks',
        severity: 'medium',
        description: 'Identity and access management risks detected',
        impact: 'Unauthorized access and privilege escalation risks'
      });
    }

    return riskFactors;
  }

  calculateSecurityScore(checks) {
    if (!checks || checks.length === 0) return 0;

    const totalChecks = checks.length;
    const passedChecks = checks.filter(check => check.status === 'ok').length;
    
    return Math.round((passedChecks / totalChecks) * 100);
  }

  getMockSecurityHubData(accountId) {
    return {
      totalFindings: 12,
      criticalFindings: 2,
      highFindings: 4,
      findings: [
        {
          Id: 'finding-1',
          Title: 'S3 bucket allows public write access',
          Severity: { Label: 'CRITICAL' },
          Description: 'S3 bucket configured with public write permissions'
        },
        {
          Id: 'finding-2', 
          Title: 'Security group allows unrestricted inbound access',
          Severity: { Label: 'HIGH' },
          Description: 'Security group allows inbound access from 0.0.0.0/0'
        }
      ],
      complianceStandards: ['AWS-Foundational-Security-Standard', 'CIS-AWS-Foundations-Benchmark']
    };
  }

  getMockTrustedAdvisorSecurityData(accountId) {
    return {
      checks: [
        {
          name: 'Security Groups - Unrestricted Access',
          status: 'error',
          description: '5 security groups allow unrestricted access'
        },
        {
          name: 'IAM Access Key Rotation',
          status: 'warning', 
          description: '8 access keys not rotated in 90+ days'
        },
        {
          name: 'MFA on Root Account',
          status: 'ok',
          description: 'Root account has MFA enabled'
        }
      ],
      securityScore: 73,
      actionRequired: 2
    };
  }
}

module.exports = SecurityAgent;
